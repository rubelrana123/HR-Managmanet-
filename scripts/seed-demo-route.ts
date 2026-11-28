/**
 * Demo GPS day for the timeline: writes location points for one employee on one day so the
 * Google-Timeline-style screen has something to show without walking around.
 * Writes location_pings only (no punches, so attendance is untouched).
 *
 *   npm run seed:demo-route                         yesterday, employee@roottop-demo.com
 *   npm run seed:demo-route -- --date 2026-11-25 --email someone@company.com
 *   npm run seed:demo-route -- --remove             delete that day's points again
 *
 * Day (Asia/Dhaka): at the office 09:00-11:00 -> walk 600 m -> ride 5 km -> client visit
 * 25 min -> ride back -> office until 18:00. Starts at the company's first office zone.
 */
import "dotenv/config";
import { prisma } from "../src/app/lib/prisma";
import { dateTimeUtils } from "../src/app/utils/dateTime";

const arg = (name: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
};

const STEP_MS = 30_000;

const main = async () => {
    const email = arg("email") ?? "employee@roottop-demo.com";
    const employee = await prisma.employee.findFirst({
        where: { email, isDeleted: false },
        include: { branch: true, company: { select: { timeZone: true } } },
    });
    if (!employee) throw new Error(`No employee with email ${email}`);

    const timeZone = dateTimeUtils.timeZoneOf(employee);
    const date = arg("date") ?? dateTimeUtils.addDays(dateTimeUtils.todayIn(timeZone), -1);
    if (!dateTimeUtils.isValidDate(date)) throw new Error("--date must be YYYY-MM-DD");

    const from = dateTimeUtils.zonedTimeToUtc(date, "00:00", timeZone);
    const to = dateTimeUtils.zonedTimeToUtc(dateTimeUtils.addDays(date, 1), "00:00", timeZone);
    const where = { employeeId: employee.id, recordedAt: { gte: from, lt: to } };

    if (process.argv.includes("--remove")) {
        const { count } = await prisma.locationPing.deleteMany({ where });
        console.log(`Removed ${count} points for ${email} on ${date}.`);
        return;
    }

    if ((await prisma.locationPing.count({ where })) > 0) {
        console.log(`${email} already has points on ${date} - nothing to do (use --remove first).`);
        return;
    }

    const zone = await prisma.hotspot.findFirst({
        where: { companyId: employee.companyId, isActive: true, isDeleted: false },
        orderBy: { createdAt: "asc" },
    });
    const office = { lat: zone?.latitude ?? 23.7808, lng: zone?.longitude ?? 90.4152 };

    const rows: { latitude: number; longitude: number; accuracy: number; speed: number | null; recordedAt: Date }[] = [];
    let t = dateTimeUtils.zonedTimeToUtc(date, "09:00", timeZone).getTime();
    const jitter = () => (Math.random() - 0.5) * 0.00015; // about ±8 m
    const add = (lat: number, lng: number, speed: number | null, accuracy = 8 + Math.random() * 10) => {
        rows.push({ latitude: lat, longitude: lng, accuracy, speed, recordedAt: new Date(t) });
        t += STEP_MS;
    };
    const stay = (lat: number, lng: number, minutes: number) => {
        for (let i = 0; i < (minutes * 60_000) / STEP_MS; i++) add(lat + jitter(), lng + jitter(), 0);
    };
    const move = (a: { lat: number; lng: number }, b: { lat: number; lng: number }, minutes: number, speed: number) => {
        const n = Math.max(2, (minutes * 60_000) / STEP_MS);
        const span = Math.hypot(b.lat - a.lat, b.lng - a.lng);
        for (let i = 1; i <= n; i++) {
            // gentle curve (5% of the distance) so the route doesn't look like a ruler line
            const f = i / n;
            const bend = Math.sin(f * Math.PI) * span * 0.05;
            add(a.lat + (b.lat - a.lat) * f + bend, a.lng + (b.lng - a.lng) * f, speed);
        }
    };

    const busStop = { lat: office.lat + 0.0054, lng: office.lng + 0.0005 }; // ~600 m north
    const client = { lat: busStop.lat + 0.012, lng: busStop.lng + 0.045 }; // ~5 km north-east

    stay(office.lat, office.lng, 120); // 09:00-11:00 at the office
    move(office, busStop, 8, 1.3); // walk ~600 m (4.5 km/h)
    stay(busStop.lat, busStop.lng, 5); // waiting at the bus stop
    move(busStop, client, 12, 7); // bus / car ~5 km (25 km/h)
    stay(client.lat, client.lng, 25); // client visit
    move(client, office, 25, 3.5); // rickshaw back ~5.5 km (13 km/h)
    const endOfDay = dateTimeUtils.zonedTimeToUtc(date, "18:00", timeZone).getTime();
    stay(office.lat, office.lng, Math.max(10, (endOfDay - t) / 60_000));

    await prisma.locationPing.createMany({
        data: rows.map((r) => ({ ...r, companyId: employee.companyId, employeeId: employee.id })),
    });
    console.log(`Added ${rows.length} points for ${email} on ${date} (${timeZone}). Open the timeline for that day.`);
};

main()
    .catch((e) => {
        console.error(e instanceof Error ? e.message : e);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());

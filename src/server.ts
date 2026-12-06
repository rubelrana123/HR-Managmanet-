import app from "./app";
import { startEmploymentClock } from "./app/module/employee/employmentHistory";
import { envVars } from "./app/config/env";
import { seedDefaultEmployee, seedSuperAdmin } from "./app/utils/seed";

const bootstrap = async () => {
    try {
        await seedSuperAdmin();
        await seedDefaultEmployee();

        startEmploymentClock();
        app.listen(envVars.PORT, () => {
            console.log(`HR Management server is running on http://localhost:${envVars.PORT}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

bootstrap();

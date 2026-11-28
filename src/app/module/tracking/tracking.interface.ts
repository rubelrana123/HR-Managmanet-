export interface ITrackingPoint {
    latitude: number;
    longitude: number;
    accuracy?: number;
    speed?: number;
    heading?: number;
    recordedAt?: string;
}

export interface IPingPayload {
    points: ITrackingPoint[];
}

export interface ILiveQuery {
    companyId?: string;
    branchId?: string;
    departmentId?: string;
}

export interface IHistoryQuery {
    /** whole local day (branch time zone), YYYY-MM-DD; default today */
    date?: string;
    /** or an explicit ISO range (max 7 days); overrides `date` */
    from?: string;
    to?: string;
}

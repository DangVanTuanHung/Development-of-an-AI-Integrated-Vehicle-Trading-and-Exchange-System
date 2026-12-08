const detailStatuses = new Set(["PUBLISHED", "RESERVED", "SOLD", "EXCHANGED"]);

export const canOpenMarketplaceListing = (status: string) => detailStatuses.has(status);

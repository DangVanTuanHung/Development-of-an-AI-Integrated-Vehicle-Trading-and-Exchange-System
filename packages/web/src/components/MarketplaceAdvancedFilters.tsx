import { marketplaceSortOptions, type MarketplaceFilters } from "../../../shared-code/src/utils/marketplaceListingFilters";
import type { MarketplaceBrand } from "../services/marketplace";

type Props = {
  filters: MarketplaceFilters;
  brands: MarketplaceBrand[];
  setFilters: (filters: MarketplaceFilters) => void;
};

const control = "mt-1 block w-full rounded-xl border border-violet-100 bg-white px-3 py-2 text-slate-800";

export default function MarketplaceAdvancedFilters({ filters, brands, setFilters }: Props) {
  return <div className="grid w-full grid-cols-2 gap-2 border-t border-violet-100 pt-3 sm:grid-cols-4">
    <label className="text-sm font-medium">Hãng xe
      <select className={control} value={filters.brandId} onChange={event => setFilters({ ...filters, brandId: event.target.value })}>
        <option value="">Tất cả hãng</option>
        {filters.brandId && !brands.some(brand => String(brand.id) === filters.brandId) && <option value={filters.brandId}>Hãng đã chọn</option>}
        {brands.map(brand => <option value={brand.id} key={brand.id}>{brand.name}</option>)}
      </select>
    </label>
    <label className="text-sm font-medium">Giá từ (₫)
      <input className={control} inputMode="numeric" value={filters.minPrice} maxLength={15} onChange={event => setFilters({ ...filters, minPrice: event.target.value })} />
    </label>
    <label className="text-sm font-medium">Giá đến (₫)
      <input className={control} inputMode="numeric" value={filters.maxPrice} maxLength={15} onChange={event => setFilters({ ...filters, maxPrice: event.target.value })} />
    </label>
    <label className="text-sm font-medium">Sắp xếp
      <select className={control} value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value as MarketplaceFilters["sort"] })}>
        {marketplaceSortOptions.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
      </select>
    </label>
  </div>;
}

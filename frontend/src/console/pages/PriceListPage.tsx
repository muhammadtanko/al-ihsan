import { useState } from "react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { PRICING_META } from "../data/investigations";
import { fmtN } from "../data/utils";
import { ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, SearchFilter } from "../components/Filters";

// The approved prices for every investigation — what a claim is paid at. Read only:
// the figures are set by AL-IHSAN (administrators edit them on Investigation Prices).
export default function PriceListPage() {
  const { investigations, loading } = useConsoleData();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const categories = [...new Set(investigations.map((i) => i.category))];
  const shown = investigations.filter((i) => (!category || i.category === category) && matches(search, [i.service, i.category, i.id]));
  const shownFilters = [category, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ");

  return (
    <div className="space-y-4">
      <ModuleHeader
        n="17"
        title="Price List"
        description={`${PRICING_META.title}. These are the approved prices claims are paid at. When you submit a claim, each service you add starts at its price here. This list is read only.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="outline">Effective {PRICING_META.effectiveDate}</Tag>
            <ExportButton dataset="investigations" ids={shown.map((i) => i.id)} filters={shownFilters} label="Export price list" />
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3">
          <FilterSelect label="Category" all="All categories" value={category} onChange={setCategory} options={categories} className="w-64" />
          <SearchFilter value={search} onChange={setSearch} placeholder="Search a service" />
          <span className="text-[11px] text-gray-500 ml-auto">
            Showing {shown.length} of {investigations.length}
          </span>
        </div>
      </Panel>

      {loading && investigations.length === 0 && <Panel className="p-10 text-center text-sm text-gray-500">Loading the price list…</Panel>}
      {!loading && investigations.length > 0 && shown.length === 0 && (
        <Panel className="p-10 text-center text-sm text-gray-500">No services match these filters.</Panel>
      )}

      {categories.map((name) => {
        const rows = shown.filter((i) => i.category === name);
        if (rows.length === 0) return null;
        return (
          <div key={name}>
            <h2 className="text-lg mb-2 text-[#2E324D] flex items-center gap-2">
              {name} <Tag tone="neutral">{rows.length}</Tag>
            </h2>
            <Panel className="p-3">
              <Table>
                <thead>
                  <tr>
                    <Th>Service</Th>
                    <Th right>Approved price (₦)</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((inv) => (
                    <tr key={inv.id} className="border-b border-black/5">
                      <Td className="font-medium">{inv.service}</Td>
                      <Td right className="font-semibold whitespace-nowrap">
                        {fmtN(inv.approved)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Panel>
          </div>
        );
      })}
    </div>
  );
}

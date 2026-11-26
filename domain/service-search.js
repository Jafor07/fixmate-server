export function buildServiceFilter({ search, category, mode }) {
  const filter = { approvalStatus: "approved", isAvailable: true };
  if (category && category !== "All") filter.category = String(category);
  if (mode && mode !== "All") filter.serviceMode = String(mode);
  if (search) {
    const escaped = String(search)
      .slice(0, 80)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { category: { $regex: escaped, $options: "i" } },
    ];
  }
  return filter;
}

export function serviceSort(sort) {
  if (sort === "price-asc") return { basePrice: 1 };
  if (sort === "price-desc") return { basePrice: -1 };
  return { createdAt: -1 };
}

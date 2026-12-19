export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Separa el nombre de un producto de su presentación: «Yogurt fresa 2 litros» → «Yogurt fresa» y «2 litros». */
export function describe(productName: string) {
  const raw = productName.trim();
  const suffix = /\s+((?:vaso\s*)?(\d+)\s*(oz|lt|litros?)|vaso|gal[oó]n|por unidad|1 unidad|und|paquete\s+x\s*\d+)$/i.exec(raw);
  const amount = Number(suffix?.[2]);
  const label = amount ? (suffix?.[3]?.toLowerCase() === "oz" ? `Vaso ${amount} oz` : `${amount} ${amount === 1 ? "litro" : "litros"}`) : suffix?.[1] || "Presentación por confirmar";
  return { name: suffix ? raw.slice(0, suffix.index) : raw, label };
}

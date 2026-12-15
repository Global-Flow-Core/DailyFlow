"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, parseMajorToMinor, type CurrencyCode } from "@/lib/money";

type Line = {
  id: number;
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
};

type Props = {
  currency: CurrencyCode;
  documentLabel: "facture" | "devis";
};

function toMinor(raw: string, currency: CurrencyCode): bigint {
  if (!raw) return BigInt(0);
  const value = parseMajorToMinor(raw, currency);
  return value === null ? BigInt(0) : BigInt(value);
}

function quantityToMilli(raw: string): bigint | null {
  if (!/^(?:\\d+)(?:\\.\\d{1,3})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const value = BigInt(whole) * BigInt(1000) + BigInt((fraction + "000").slice(0, 3));
  return value > BigInt(0) && value <= BigInt(1_000_000_000) ? value : null;
}

function taxRateToBps(raw: string): bigint | null {
  if (!/^(?:\\d{1,3})(?:\\.\\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const value = BigInt(whole) * BigInt(100) + BigInt((fraction + "00").slice(0, 2));
  return value <= BigInt(10_000) ? value : null;
}

export function DocumentItemsEditor({ currency, documentLabel }: Props) {
  const nextId = useRef(1);
  const [lines, setLines] = useState<Line[]>([
    { id: 0, description: "", quantity: "1", unitPrice: "", discount: "0", taxRate: "0" },
  ]);

  const payload = useMemo(() => lines.map(({ description, quantity, unitPrice, discount, taxRate }) => ({
    description: description.trim(),
    quantity,
    unit_price: unitPrice,
    discount,
    tax_rate: taxRate,
  })), [lines]);

  const preview = useMemo(() => lines.reduce((sum, line) => {
    const quantity = quantityToMilli(line.quantity);
    const unitPrice = toMinor(line.unitPrice, currency);
    const discount = toMinor(line.discount, currency);
    const taxRate = taxRateToBps(line.taxRate || "0");
    if (quantity === null || taxRate === null) return sum;
    const gross = (quantity * unitPrice + BigInt(500)) / BigInt(1000);
    if (discount > gross) return sum;
    const taxable = gross - discount;
    const tax = (taxable * taxRate + BigInt(5000)) / BigInt(10000);
    return sum + taxable + tax;
  }, BigInt(0)), [lines, currency]);

  function update(id: number, key: keyof Omit<Line, "id">, value: string) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, [key]: value } : line));
  }

  function addLine() {
    if (lines.length >= 100) return;
    const id = nextId.current++;
    setLines((current) => [...current, { id, description: "", quantity: "1", unitPrice: "", discount: "0", taxRate: "0" }]);
  }

  function removeLine(id: number) {
    setLines((current) => current.length > 1 ? current.filter((line) => line.id !== id) : current);
  }

  return (
    <div className="space-y-4 sm:col-span-2 xl:col-span-3">
      <input type="hidden" name="items_json" value={JSON.stringify(payload)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Lignes du {documentLabel}</p>
          <p className="text-xs text-muted-foreground">Ajoutez les produits ou prestations, remises et taxes ligne par ligne.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addLine} disabled={lines.length >= 100}>
          <Plus className="mr-1 size-4" /> Ajouter une ligne
        </Button>
      </div>

      <div className="space-y-3">
        {lines.map((line, index) => (
          <div key={line.id} className="rounded-xl border bg-card/70 p-3">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ligne {index + 1}</p>
              <Button type="button" variant="ghost" size="icon" aria-label={`Supprimer la ligne ${index + 1}`} onClick={() => removeLine(line.id)} disabled={lines.length === 1}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <label className="grid gap-1.5 text-xs font-medium xl:col-span-2">Désignation *
                <Input value={line.description} onChange={(event) => update(line.id, "description", event.target.value)} maxLength={250} required placeholder="Produit ou prestation" />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">Quantité *
                <Input value={line.quantity} onChange={(event) => update(line.id, "quantity", event.target.value)} type="number" min="0.001" max="1000000" step="0.001" required />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">Prix unitaire ({currency}) *
                <Input value={line.unitPrice} onChange={(event) => update(line.id, "unitPrice", event.target.value)} type="number" min="0" step={currency === "XOF" || currency === "XAF" ? "1" : "0.01"} required placeholder="0" />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">Remise ({currency})
                <Input value={line.discount} onChange={(event) => update(line.id, "discount", event.target.value)} type="number" min="0" step={currency === "XOF" || currency === "XAF" ? "1" : "0.01"} />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">Taxe (%)
                <Input value={line.taxRate} onChange={(event) => update(line.id, "taxRate", event.target.value)} type="number" min="0" max="100" step="0.01" />
              </label>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-4 py-3">
        <span className="text-sm text-muted-foreground">Total estimé — recalculé et vérifié côté serveur</span>
        <strong className="text-lg tabular-nums">{formatMoney(preview, currency)}</strong>
      </div>
    </div>
  );
}

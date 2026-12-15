"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";

import { createSale } from "@/app/actions/sales";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, type CurrencyCode } from "@/lib/money";

type ProductOption = {
  id: string;
  name: string;
  sku: string | null;
  price_minor: number;
  unit_code: string;
};

type CustomerOption = {
  id: string;
  name: string;
};

type SaleLine = {
  productId: string;
  quantity: string;
  discountPercent: string;
  taxPercent: string;
};

type SaleComposerProps = {
  products: ProductOption[];
  customers: CustomerOption[];
  currency: CurrencyCode;
  canAdjustPricing: boolean;
};

export function SaleComposer({ products, customers, currency, canAdjustPricing }: SaleComposerProps) {
  const [items, setItems] = useState<SaleLine[]>([
    { productId: products[0]?.id ?? "", quantity: "1", discountPercent: "0", taxPercent: "0" },
  ]);

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  const estimatedTotal = items.reduce((total, item) => {
    const product = productById.get(item.productId);
    const quantity = Number(item.quantity);
    if (!product || !Number.isFinite(quantity) || quantity <= 0) return total;
    const discountPercent = Number(item.discountPercent);
    const taxPercent = Number(item.taxPercent);
    if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100 || !Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) return total;
    const gross = Math.round(quantity * product.price_minor);
    const discount = Math.round(gross * discountPercent / 100);
    const taxable = gross - discount;
    const tax = Math.round(taxable * taxPercent / 100);
    return total + taxable + tax;
  }, 0);

  function updateItem(index: number, patch: Partial<SaleLine>) {
    setItems((current) =>
      current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    );
  }

  function addItem() {
    if (products.length === 0) return;
    setItems((current) => [...current, { productId: products[0].id, quantity: "1", discountPercent: "0", taxPercent: "0" }]);
  }

  function removeItem(index: number) {
    setItems((current) => current.length > 1
      ? current.filter((_, itemIndex) => itemIndex !== index)
      : current);
  }

  if (products.length === 0) {
    return (
      <Card>
        <CardContent className="p-5">
          <p className="text-sm font-medium">Aucun produit actif dans le catalogue</p>
          <p className="mt-1 text-sm text-muted-foreground">Ajoutez d&apos;abord des produits pour pouvoir créer une vente.</p>
          <Link href="/products" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">
            Ouvrir les produits
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Nouvelle vente</CardTitle>
        <CardDescription>
          Cette action crée un brouillon. Le stock et les paiements ne sont pas encore modifiés.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={createSale} className="space-y-4">
          <input type="hidden" name="items_json" value={JSON.stringify(items)} />

          <label className="grid max-w-md gap-1.5 text-sm font-medium">
            Client (facultatif)
            <select name="customer_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
              <option value="">Client non renseigné</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>

          <div className="space-y-3">
            {items.map((item, index) => {
              const product = productById.get(item.productId);
              return (
                <div key={index} className={`grid gap-3 rounded-lg border p-3 sm:items-end ${canAdjustPricing ? "sm:grid-cols-[minmax(0,1fr)_100px_100px_100px_160px_40px]" : "sm:grid-cols-[minmax(0,1fr)_140px_160px_40px]"}`}>
                  <label className="grid min-w-0 gap-1.5 text-sm font-medium">
                    Produit
                    <select
                      value={item.productId}
                      onChange={(event) => updateItem(index, { productId: event.target.value })}
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                      required
                    >
                      {products.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}{option.sku ? " · " + option.sku : ""}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-normal text-muted-foreground">
                      {product ? formatMoney(product.price_minor, currency) + " / " + product.unit_code : "—"}
                    </span>
                  </label>

                  <label className="grid gap-1.5 text-sm font-medium">
                    Quantité
                    <input
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                      value={item.quantity}
                      onChange={(event) => updateItem(index, { quantity: event.target.value })}
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                    />
                  </label>

                  {canAdjustPricing ? (
                    <>
                      <label className="grid gap-1.5 text-sm font-medium">
                        Remise %
                        <input type="number" min="0" max="100" step="0.01" value={item.discountPercent} onChange={(event) => updateItem(index, { discountPercent: event.target.value })} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm" />
                      </label>
                      <label className="grid gap-1.5 text-sm font-medium">
                        Taxe %
                        <input type="number" min="0" max="100" step="0.01" value={item.taxPercent} onChange={(event) => updateItem(index, { taxPercent: event.target.value })} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm" />
                      </label>
                    </>
                  ) : null}
                  <div className="grid gap-1.5 text-sm">
                    <span className="font-medium">Sous-total estimé</span>
                    <span className="flex h-10 items-center font-semibold tabular-nums">
                      {product && Number(item.quantity) > 0
                        ? formatMoney(Math.round(Number(item.quantity) * product.price_minor), currency)
                        : "—"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    disabled={items.length === 1}
                    aria-label="Retirer cette ligne"
                    className="inline-flex size-10 items-center justify-center rounded-md border border-input text-muted-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {canAdjustPricing ? <p className="text-xs text-muted-foreground">Les remises et taxes sont calculées ligne par ligne. Leur modification est réservée aux profils ayant accès aux données financières.</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="outline" size="sm" onClick={addItem}>
              <Plus aria-hidden="true" /> Ajouter une ligne
            </Button>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Total estimé · {currency}</p>
              <p className="text-xl font-semibold tabular-nums">{formatMoney(estimatedTotal, currency)}</p>
            </div>
          </div>

          <label className="grid max-w-xl gap-1.5 text-sm font-medium">
            Note (facultative)
            <input
              name="notes"
              maxLength={500}
              className="h-10 rounded-md border border-input bg-card px-3 text-sm"
              placeholder="Informations sur cette vente"
            />
          </label>

          <Button type="submit">Créer le brouillon de vente</Button>
        </form>
      </CardContent>
    </Card>
  );
}

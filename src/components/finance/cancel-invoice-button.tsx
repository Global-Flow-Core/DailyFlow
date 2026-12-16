"use client";

import { cancelInvoice } from "@/app/actions/finance";
import { Button } from "@/components/ui/button";

export function CancelInvoiceButton({ invoiceId }: { invoiceId: string }) {
  return (
    <form
      action={cancelInvoice}
      onSubmit={(event) => {
        if (!window.confirm("Annuler définitivement cette facture non réglée ? Cette action sera enregistrée dans l'historique d'audit.")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <Button type="submit" variant="destructive" size="sm">
        Annuler la facture
      </Button>
    </form>
  );
}

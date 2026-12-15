"use client";

import { archiveBudget } from "@/app/actions/finance";
import { Button } from "@/components/ui/button";

export function BudgetArchiveButton({ budgetId }: { budgetId: string }) {
  return (
    <form action={archiveBudget}>
      <input type="hidden" name="budget_id" value={budgetId} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        onClick={(event) => {
          if (!window.confirm("Archiver ce budget ? Il restera consultable dans l'historique, mais ne sera plus actif.")) {
            event.preventDefault();
          }
        }}
      >
        Archiver le budget
      </Button>
    </form>
  );
}

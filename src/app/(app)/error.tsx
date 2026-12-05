"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <CardTitle>Une erreur est survenue</CardTitle>
            <CardDescription>
              L&apos;opération n&apos;a pas pu aboutir. Vous pouvez réessayer.
              {error.digest ? ` Référence : ${error.digest}` : null}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Button onClick={reset}>Réessayer</Button>
      </CardContent>
    </Card>
  );
}

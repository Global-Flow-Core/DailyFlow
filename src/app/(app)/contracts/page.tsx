import type { Metadata } from "next";
import Link from "next/link";
import { FileSignature } from "lucide-react";

import { createEmployeeContract, updateEmployeeContractStatus } from "@/app/actions/recruitment-contracts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Contrats" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };
const contractLabels: Record<string, string> = { permanent: "CDI", fixed_term: "CDD", temporary: "Temporaire", internship: "Stage", contractor: "Prestataire" };
const statusLabels: Record<string, string> = { planned: "À venir", active: "En cours", expired: "Expiré", terminated: "Terminé" };

export default async function ContractsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("contracts");
  const context = await getActiveBusinessContext();
  const params = searchParams ? await searchParams : {};
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManage = permissions.has("contracts.manage");
  const canReadHr = permissions.has("contracts.hr.read");

  const [contractsResult, employeesResult, assignmentsResult] = await Promise.all([
    context.supabase.from("employee_contracts")
      .select("id,employee_id,employee_user_id,location_id,reference,contract_type,position_title,start_date,end_date,status,created_at")
      .eq("organization_id", context.activeOrganization.id).order("start_date", { ascending: false }).limit(200),
    context.supabase.from("employees")
      .select("id,employee_number,first_name,last_name,user_id,status")
      .eq("organization_id", context.activeOrganization.id).order("last_name").limit(300),
    context.supabase.from("employee_locations")
      .select("employee_id,location_id,is_primary")
      .eq("organization_id", context.activeOrganization.id),
  ]);
  if (contractsResult.error || employeesResult.error || assignmentsResult.error) throw new Error("Impossible de charger les contrats.");

  const contracts = contractsResult.data ?? [];
  const employees = employeesResult.data ?? [];
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const locationById = new Map(context.locations.map((location) => [location.id, location]));
  const locationsByEmployee = new Map<string, { id: string; name: string; primary: boolean }[]>();
  for (const assignment of assignmentsResult.data ?? []) {
    const location = locationById.get(assignment.location_id);
    if (!location) continue;
    const list = locationsByEmployee.get(assignment.employee_id) ?? [];
    list.push({ id: location.id, name: location.name, primary: assignment.is_primary });
    locationsByEmployee.set(assignment.employee_id, list);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Contrats de travail" description="Consultez les contrats et suivez leur période de validité." badge={<Badge variant="info">Phase 4 — RH</Badge>} />
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/hr">Gestion RH</Link></Button><Button asChild variant="outline"><Link href="/recruitment">Recrutement</Link></Button></div>
      {params.success ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Opération enregistrée avec succès.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{params.error === "forbidden" ? "Votre rôle ne permet pas cette opération." : "Impossible d'enregistrer le contrat. Vérifiez les informations et les droits."}</p> : null}

      {canManage ? <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileSignature className="size-5" /> Enregistrer un contrat</CardTitle><CardDescription>Les contrats sont liés à une fiche employé et à un établissement. Les informations salariales ne sont pas stockées dans ce module.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {employees.filter((employee) => employee.user_id && employee.status !== "terminated").map((employee) => {
            const locations = locationsByEmployee.get(employee.id) ?? [];
            return <details key={employee.id} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{employee.first_name} {employee.last_name} · {employee.employee_number}</summary>
              <form action={createEmployeeContract} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="employee_id" value={employee.id} />
                <label className="grid gap-1 text-xs font-medium">Établissement<select name="location_id" required defaultValue={locations.find((location) => location.primary)?.id ?? locations[0]?.id ?? ""} className="h-10 rounded-md border border-input bg-card px-3 text-sm">{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
                <label className="grid gap-1 text-xs font-medium">Type de contrat<select name="contract_type" defaultValue="permanent" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="permanent">CDI</option><option value="fixed_term">CDD</option><option value="temporary">Temporaire</option><option value="internship">Stage</option><option value="contractor">Prestataire</option></select></label>
                <label className="grid gap-1 text-xs font-medium">Poste<Input name="position_title" required maxLength={160} /></label>
                <label className="grid gap-1 text-xs font-medium">Référence du contrat<Input name="reference" maxLength={80} /></label>
                <label className="grid gap-1 text-xs font-medium">Date de début<Input name="start_date" type="date" required /></label>
                <label className="grid gap-1 text-xs font-medium">Date de fin (facultative)<Input name="end_date" type="date" /></label>
                <div className="sm:col-span-2"><Button type="submit">Enregistrer le contrat</Button></div>
              </form>
            </details>;
          })}
          {employees.filter((employee) => employee.user_id && employee.status !== "terminated").length === 0 ? <p className="text-sm text-muted-foreground">Aucun employé lié à un compte actif. Associez d&apos;abord les comptes depuis la gestion RH.</p> : null}
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle>{canReadHr ? "Contrats des collaborateurs" : "Mes contrats"}</CardTitle><CardDescription>{contracts.length} contrat(s) visible(s) selon vos permissions.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {contracts.length === 0 ? <p className="text-sm text-muted-foreground">Aucun contrat disponible.</p> : contracts.map((contract) => {
            const employee = employeeById.get(contract.employee_id);
            const location = locationById.get(contract.location_id);
            return <div key={contract.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{contract.position_title}</p><p className="text-sm text-muted-foreground">{employee ? employee.first_name + " " + employee.last_name : "Mon contrat"} · {location?.name ?? "Établissement"}</p></div><Badge variant={contract.status === "active" ? "success" : "outline"}>{statusLabels[contract.status] ?? contract.status}</Badge></div>
              <p className="mt-2 text-xs text-muted-foreground">{contractLabels[contract.contract_type] ?? contract.contract_type} · {contract.start_date} → {contract.end_date ?? "Sans date de fin"}{contract.reference ? " · " + contract.reference : ""}</p>
              {canManage ? <form action={updateEmployeeContractStatus} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="contract_id" value={contract.id} /><label className="grid gap-1 text-xs font-medium">Statut<select name="status" defaultValue={contract.status === "planned" ? "active" : contract.status} className="h-9 rounded-md border border-input bg-card px-2 text-sm"><option value="active">En cours</option><option value="expired">Expiré</option><option value="terminated">Terminé</option></select></label><Button type="submit" size="sm" variant="outline">Mettre à jour</Button></form> : null}
            </div>;
          })}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Les employés voient uniquement leurs propres contrats. Les autres contrats sont réservés aux rôles RH autorisés.</p>
    </div>
  );
}

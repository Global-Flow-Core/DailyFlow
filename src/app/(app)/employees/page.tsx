import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseBusiness, Users } from "lucide-react";

import { createEmployee, terminateEmployee, updateEmployeeStatus } from "@/app/actions/hr";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Employés" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

const errors: Record<string, string> = {
  forbidden: "Votre rôle ne permet pas cette opération ou vous n'avez pas accès à tous les établissements concernés.",
  invalid: "Vérifiez les informations saisies et les établissements sélectionnés.",
  duplicate: "Ce matricule existe déjà dans cette entreprise.",
  save: "L'opération n'a pas pu être enregistrée. Réessayez.",
};

const statusLabels: Record<string, string> = {
  active: "Actif",
  on_leave: "En congé",
  suspended: "Suspendu",
  terminated: "Terminé",
};

const departureReasonLabels: Record<string, string> = {
  dismissal: "Licenciement", resignation: "Démission", contract_end: "Fin de contrat",
  mutual_agreement: "Rupture d'un commun accord", retirement: "Retraite", other: "Autre",
};

const employmentLabels: Record<string, string> = {
  permanent: "CDI",
  fixed_term: "CDD",
  temporary: "Temporaire",
  intern: "Stagiaire",
  contractor: "Prestataire",
};

export default async function EmployeesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("employees");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canRead = permissions.has("employees.read");
  const canManage = permissions.has("hr.manage");
  const canReadSensitiveHr = permissions.has("hr.read") || canManage;
  const params = searchParams ? await searchParams : {};

  if (!canRead) {
    return (
      <Card>
        <CardContent className="p-6">
          <Badge variant="outline">Accès limité</Badge>
          <p className="mt-3 text-sm text-muted-foreground">
            Votre rôle ne permet pas de consulter les fiches employés.
          </p>
        </CardContent>
      </Card>
    );
  }

  const [employeesResult, assignmentsResult, sensitiveEmployeesResult] = await Promise.all([
    context.supabase
      .from("employees")
      .select("id,employee_number,first_name,last_name,job_title,department,employment_type,status,hired_on,created_at")
      .eq("organization_id", context.activeOrganization.id)
      .order("last_name")
      .order("first_name")
      .limit(200),
    context.supabase
      .from("employee_locations")
      .select("employee_id,location_id,is_primary")
      .eq("organization_id", context.activeOrganization.id),
    canReadSensitiveHr
      ? context.supabase.rpc("get_employee_sensitive_details", {
          p_organization_id: context.activeOrganization.id,
        })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (employeesResult.error || assignmentsResult.error || sensitiveEmployeesResult.error) {
    throw new Error("Impossible de charger les fiches employés.");
  }

  const employees = employeesResult.data ?? [];
  type EmployeeSensitiveDetails = {
    employee_id: string;
    email: string | null;
    phone: string | null;
    departure_reason: string | null;
    departure_date: string | null;
  };
  const sensitiveEmployees = (sensitiveEmployeesResult.data ?? []) as EmployeeSensitiveDetails[];
  const sensitiveEmployeesById = new Map<string, EmployeeSensitiveDetails>(
    sensitiveEmployees.map((employee: EmployeeSensitiveDetails) => [employee.employee_id, employee]),
  );
  const assignmentsByEmployee = new Map<string, { name: string; isPrimary: boolean }[]>();
  for (const assignment of assignmentsResult.data ?? []) {
    const location = context.locations.find((item) => item.id === assignment.location_id);
    if (!location) continue;
    const current = assignmentsByEmployee.get(assignment.employee_id) ?? [];
    current.push({ name: location.name, isPrimary: assignment.is_primary });
    assignmentsByEmployee.set(assignment.employee_id, current);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employés"
        description="Annuaire du personnel de votre entreprise, avec affectations multi-établissements."
        badge={<Badge variant="info">Phase RH — première version</Badge>}
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href="/hr">Ouvrir le suivi RH</Link></Button>
        <Button asChild variant="outline"><Link href="/myhr">Mon espace RH</Link></Button>
      </div>

      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          La fiche employé a été créée.
        </p>
      ) : null}
      {params.success === "terminated" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le départ de l&apos;employé a été enregistré. Sa fiche est conservée dans les archives RH.</p>
      ) : null}
      {params.success === "status" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le statut de l&apos;employé a été mis à jour.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errors[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">Employés visibles</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{employees.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">{employees.filter((item) => item.status === "active").length} actif(s) · {employees.filter((item) => item.status === "terminated").length} départ(s)</p>
            </div>
            <span className="rounded-lg bg-secondary p-3 text-primary"><Users className="size-5" /></span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">Établissements accessibles</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{context.locations.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Affectations contrôlées par établissement</p>
            </div>
            <span className="rounded-lg bg-secondary p-3 text-primary"><BriefcaseBusiness className="size-5" /></span>
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ajouter un employé</CardTitle>
            <CardDescription>
              Une fiche peut être affectée à plusieurs établissements. Les informations personnelles ne sont visibles qu&apos;aux rôles autorisés.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {context.locations.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun établissement accessible pour créer une fiche employé.</p>
            ) : (
              <form action={createEmployee} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <label className="grid gap-1.5 text-sm font-medium">
                  Matricule *
                  <Input name="employee_number" required maxLength={40} placeholder="EMP-001" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Prénom *
                  <Input name="first_name" required maxLength={100} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Nom *
                  <Input name="last_name" required maxLength={100} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  E-mail
                  <Input name="email" type="email" maxLength={320} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Téléphone
                  <Input name="phone" type="tel" maxLength={40} placeholder="+225..." />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Poste
                  <Input name="job_title" maxLength={120} placeholder="Responsable commercial" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Département
                  <Input name="department" maxLength={100} placeholder="Ventes, Finance..." />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Type de contrat *
                  <select name="employment_type" defaultValue="permanent" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                    <option value="permanent">CDI</option>
                    <option value="fixed_term">CDD</option>
                    <option value="temporary">Temporaire</option>
                    <option value="intern">Stagiaire</option>
                    <option value="contractor">Prestataire</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Date d&apos;embauche *
                  <Input name="hired_on" type="date" required />
                </label>
                <div className="grid gap-2 sm:col-span-2 xl:col-span-3">
                  <p className="text-sm font-medium">Établissements affectés *</p>
                  <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2 xl:grid-cols-3">
                    {context.locations.map((location) => (
                      <label key={location.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="location_ids"
                          value={location.id}
                          defaultChecked={location.id === context.activeLocation?.id}
                          className="size-4 rounded border-input"
                        />
                        {location.name}
                      </label>
                    ))}
                  </div>
                </div>
                <label className="grid gap-1.5 text-sm font-medium">
                  Établissement principal *
                  <select
                    name="primary_location_id"
                    defaultValue={context.activeLocation?.id ?? context.locations[0].id}
                    required
                    className="h-10 rounded-md border border-input bg-card px-3 text-sm"
                  >
                    {context.locations.map((location) => (
                      <option key={location.id} value={location.id}>{location.name}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                  Notes
                  <Input name="notes" maxLength={1000} placeholder="Informations professionnelles utiles (facultatif)" />
                </label>
                <div className="sm:col-span-2 xl:col-span-3">
                  <Button type="submit">Créer la fiche employé</Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter les employés, mais pas créer ou modifier leurs statuts.</p>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">La fin de contrat dans cet annuaire archive la fiche RH. Si la personne possède aussi un compte DailyFlow, désactivez également son accès dans <Link href="/members" className="font-medium text-primary underline underline-offset-4">Membres et accès</Link>.</p>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Annuaire des employés</CardTitle>
          <CardDescription>{employees.length} fiche(s) visible(s) selon vos permissions et vos établissements.</CardDescription>
        </CardHeader>
        <CardContent>
          {employees.length === 0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Users className="mb-2 size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Aucun employé enregistré</p>
              <p className="mt-1 text-xs text-muted-foreground">Les fiches créées apparaîtront ici.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employé</th>
                    <th className="px-4 py-3 font-medium">Poste / département</th>
                    <th className="px-4 py-3 font-medium">Contrat</th>
                    <th className="px-4 py-3 font-medium">Établissements</th>
                    <th className="px-4 py-3 font-medium">Statut</th>
                    {canManage ? <th className="px-4 py-3 font-medium">Modifier le statut</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {employees.map((employee) => {
                    const assignments = assignmentsByEmployee.get(employee.id) ?? [];
                    return (
                      <tr key={employee.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-medium">{employee.first_name} {employee.last_name}</p>
                          <p className="text-xs text-muted-foreground">{employee.employee_number}</p>
                          <p className="text-xs text-muted-foreground">{canReadSensitiveHr ? (sensitiveEmployeesById.get(employee.id)?.email || sensitiveEmployeesById.get(employee.id)?.phone || "—") : "Coordonnées réservées aux RH"}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p>{employee.job_title || "—"}</p>
                          <p className="text-xs text-muted-foreground">{employee.department || "—"}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{employmentLabels[employee.employment_type] ?? employee.employment_type}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {assignments.map((assignment) => (
                              <Badge key={assignment.name} variant={assignment.isPrimary ? "secondary" : "outline"}>
                                {assignment.name}{assignment.isPrimary ? " · principal" : ""}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={employee.status === "active" ? "success" : employee.status === "terminated" ? "secondary" : "outline"}>
                            {statusLabels[employee.status] ?? employee.status}
                          </Badge>
                          {employee.status === "terminated" && canReadSensitiveHr ? <p className="mt-1 text-xs text-muted-foreground">{departureReasonLabels[sensitiveEmployeesById.get(employee.id)?.departure_reason ?? ""] ?? sensitiveEmployeesById.get(employee.id)?.departure_reason ?? "Départ"} · {sensitiveEmployeesById.get(employee.id)?.departure_date ?? "Date non renseignée"}</p> : null}
                        </td>
                        {canManage ? (
                          <td className="px-4 py-3">
                            {employee.status !== "terminated" ? <form action={updateEmployeeStatus} className="flex items-center gap-2">
                              <input type="hidden" name="employee_id" value={employee.id} />
                              <select name="status" defaultValue={employee.status} className="h-9 rounded-md border border-input bg-card px-2 text-xs">
                                <option value="active">Actif</option>
                                <option value="on_leave">En congé</option>
                                <option value="suspended">Suspendu</option>
                                 
                              </select>
                              <Button type="submit" size="sm" variant="outline">Enregistrer</Button>
                            </form> : <p className="text-xs text-muted-foreground">Départ définitif enregistré</p>}
                            {employee.status !== "terminated" ? (
                              <details className="mt-2 rounded-md border border-destructive/20 p-2">
                                <summary className="cursor-pointer text-xs font-medium text-destructive">Gérer le départ / licenciement</summary>
                                <form action={terminateEmployee} className="mt-2 grid gap-2">
                                  <input type="hidden" name="employee_id" value={employee.id} />
                                  <label className="grid gap-1 text-xs font-medium">Motif
                                    <select name="departure_reason" required defaultValue="" className="h-9 rounded-md border border-input bg-card px-2 text-xs">
                                      <option value="" disabled>Choisir un motif</option>
                                      <option value="dismissal">Licenciement</option>
                                      <option value="resignation">Démission</option>
                                      <option value="contract_end">Fin de contrat</option>
                                      <option value="mutual_agreement">Rupture d&apos;un commun accord</option>
                                      <option value="retirement">Départ à la retraite</option>
                                      <option value="other">Autre</option>
                                    </select>
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium">Date effective
                                    <Input name="departure_date" type="date" required max={new Date().toISOString().slice(0,10)} defaultValue={new Date().toISOString().slice(0,10)} />
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium">Note (facultatif)
                                    <textarea name="departure_notes" maxLength={1000} rows={2} className="rounded-md border border-input bg-card p-2 text-xs" />
                                  </label>
                                  <Button type="submit" size="sm" variant="destructive">Confirmer le départ</Button>
                                </form>
                              </details>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Employés ayant quitté l&apos;entreprise</CardTitle>
          <CardDescription>Les fiches sont conservées à des fins d&apos;historique RH et ne sont plus considérées comme actives.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {employees.filter((item) => item.status === "terminated").length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun départ enregistré.</p>
          ) : employees.filter((item) => item.status === "terminated").map((employee) => (
            <div key={employee.id} className="flex flex-col gap-1 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-sm font-medium">{employee.first_name} {employee.last_name} · {employee.employee_number}</p><p className="text-xs text-muted-foreground">{employmentLabels[employee.employment_type] ?? employee.employment_type}{canReadSensitiveHr ? ` · ${departureReasonLabels[sensitiveEmployeesById.get(employee.id)?.departure_reason ?? ""] ?? sensitiveEmployeesById.get(employee.id)?.departure_reason ?? "Départ"} · ${sensitiveEmployeesById.get(employee.id)?.departure_date ?? "Date non renseignée"}` : ""}</p></div>
              <Badge variant="secondary">Terminé</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

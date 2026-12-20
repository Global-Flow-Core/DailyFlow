"use client";

import { useActionState, useState } from "react";

import { archiveCustomEmployeeGrade, assignCustomEmployeeGrade, saveCustomEmployeeGrade } from "@/app/actions/custom-grades";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PermissionOption = { id: string; code: string; name: string; description: string | null };
type Grade = { id: string; name: string; code: string; description: string | null; is_active: boolean };
type Employee = { id: string; user_id: string; custom_role_id: string | null };

type Props = { grades: Grade[]; permissions: PermissionOption[]; employees: Employee[]; gradePermissions: Record<string, string[]> };

const PROTECTED = new Set([
  "permissions.manage", "members.manage", "locations.manage", "organization.manage",
  "subscription.read", "career.employer.read", "dashboard.read",\n  "finance.read", "finances.read", "finance.manage", "budgets.read", "budgets.manage",\n  "expenses.read", "expenses.manage", "revenues.read", "revenues.manage",
]);

export function CustomEmployeeGrades({ grades, permissions, employees, gradePermissions }: Props) {
  const [state, formAction, pending] = useActionState(saveCustomEmployeeGrade, null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const visible = permissions.filter((permission) =>
    !PROTECTED.has(permission.code) &&
    [permission.name, permission.code, permission.description ?? ""].join(" ").toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Grades personnalisés des employés</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Créez des niveaux propres à votre entreprise, puis attribuez-les aux employés. Chaque grade possède uniquement les permissions sélectionnées.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Créer un grade</CardTitle>
          <CardDescription>Exemples : Caissier, Responsable de stock, Superviseur commercial.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">Nom du grade</span>
                <input name="name" required minLength={2} maxLength={80} placeholder="Ex. Responsable de stock" className="h-10 w-full rounded-md border border-input bg-background px-3" />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">Identifiant technique</span>
                <input name="code" required pattern="[a-z][a-z0-9_]{1,47}" maxLength={48} placeholder="responsable_stock" className="h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-sm" />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Description (facultatif)</span>
              <textarea name="description" maxLength={500} rows={2} placeholder="Décrivez les responsabilités de ce grade…" className="w-full rounded-md border border-input bg-background p-3" />
            </label>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="text-sm font-medium">Permissions autorisées</p><p className="text-xs text-muted-foreground">{selectedPermissions.length} droit(s) sélectionné(s)</p></div>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un droit…" aria-label="Rechercher une permission" className="h-9 rounded-md border border-input bg-background px-3 text-sm" />
              </div>
              <div className="grid max-h-80 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                {visible.map((permission) => (
                  <label key={permission.id} className="flex items-start gap-2 rounded-md p-2 text-sm hover:bg-muted/40">
                    <input type="checkbox" name="permissionIds" value={permission.id} checked={selectedPermissions.includes(permission.id)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission.id] : current.filter((id) => id !== permission.id))} className="mt-1 size-4 accent-primary" />
                    <span><span className="block font-medium">{permission.name}</span><span className="block text-xs text-muted-foreground">{permission.code}</span></span>
                  </label>
                ))}
                {visible.length === 0 ? <p className="col-span-full p-4 text-center text-sm text-muted-foreground">Aucun droit correspondant.</p> : null}
              </div>
              <p className="text-xs text-muted-foreground">Les droits fondamentaux d’administration, de sécurité et de gestion des abonnements restent réservés au propriétaire.</p>
            </div>
            {state && !state.ok ? <p role="alert" className="text-sm text-destructive">{state.error === "invalid" ? "Vérifiez le nom, le code et les permissions sélectionnées." : state.error === "forbidden" ? "Action réservée au propriétaire." : state.error === "conflict" ? "Ce code de grade existe déjà dans cette entreprise." : "Une erreur est survenue lors de l’enregistrement."}</p> : null}
            {state?.ok ? <p role="status" className="text-sm text-emerald-600">{state.customRoleId ? "Grade enregistré avec succès." : "Opération terminée."}</p> : null}
            <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Créer le grade"}</Button></div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Grades créés</CardTitle><CardDescription>Ces grades ne s’appliquent qu’à cette entreprise.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {grades.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Aucun grade personnalisé pour le moment.</p> : grades.map((grade) => (
            <div key={grade.id} className="space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{grade.name}</p><Badge variant={grade.is_active ? "success" : "secondary"}>{grade.is_active ? "Actif" : "Archivé"}</Badge></div><p className="mt-1 font-mono text-xs text-muted-foreground">{grade.code}</p>{grade.description ? <p className="mt-1 text-sm text-muted-foreground">{grade.description}</p> : null}<p className="mt-2 text-xs text-muted-foreground">{employees.filter((employee) => employee.custom_role_id === grade.id).length} employé(s)</p></div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={!grade.is_active} onClick={() => { setEditingGradeId(editingGradeId === grade.id ? null : grade.id); setSelectedPermissions(gradePermissions[grade.id] ?? []); }}>{editingGradeId === grade.id ? "Fermer" : "Modifier"}</Button>
                  {grade.is_active ? <form action={archiveCustomEmployeeGrade}><input type="hidden" name="customRoleId" value={grade.id} /><Button type="submit" size="sm" variant="destructive">Archiver</Button></form> : null}
                </div>
              </div>
              {editingGradeId === grade.id ? <form action={formAction} className="space-y-3 border-t pt-3">
                <input type="hidden" name="customRoleId" value={grade.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm"><span className="font-medium">Nom</span><input name="name" required minLength={2} maxLength={80} defaultValue={grade.name} className="h-9 w-full rounded-md border border-input bg-background px-3" /></label>
                  <label className="space-y-1 text-sm"><span className="font-medium">Code</span><input name="code" required pattern="[a-z][a-z0-9_]{1,47}" maxLength={48} defaultValue={grade.code} className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-sm" /></label>
                </div>
                <label className="block space-y-1 text-sm"><span className="font-medium">Description</span><textarea name="description" maxLength={500} rows={2} defaultValue={grade.description ?? ""} className="w-full rounded-md border border-input bg-background p-2" /></label>
                <div className="space-y-2"><p className="text-sm font-medium">Permissions du grade</p><div className="grid max-h-64 gap-2 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">{permissions.filter((permission) => !PROTECTED.has(permission.code)).map((permission) => <label key={permission.id} className="flex items-start gap-2 rounded p-2 text-xs hover:bg-muted/40"><input type="checkbox" name="permissionIds" value={permission.id} checked={selectedPermissions.includes(permission.id)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission.id] : current.filter((id) => id !== permission.id))} className="mt-0.5 size-4 accent-primary" /><span><span className="block font-medium">{permission.name}</span><span className="font-mono text-muted-foreground">{permission.code}</span></span></label>)}</div></div>
                <Button type="submit" size="sm" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer les modifications"}</Button>
              </form> : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Attribuer un grade</CardTitle><CardDescription>Seuls les employés actifs peuvent recevoir un grade personnalisé.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {employees.filter((employee) => employee.user_id).length === 0 ? <p className="text-sm text-muted-foreground">Aucun employé actif disponible dans cette entreprise.</p> : employees.filter((employee) => employee.user_id).map((employee) => (
            <form key={employee.id} action={assignCustomEmployeeGrade} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <input type="hidden" name="memberId" value={employee.id} />
              <div><p className="text-sm font-medium">Employé · {employee.user_id.slice(0, 8)}…</p><p className="text-xs text-muted-foreground">{employee.custom_role_id ? `Grade : ${grades.find((grade) => grade.id === employee.custom_role_id)?.name ?? "Personnalisé"}` : "Grade standard"}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <select name="customRoleId" required defaultValue={employee.custom_role_id ?? ""} className="h-9 min-w-44 rounded-md border border-input bg-background px-2 text-sm">
                  <option value="">Grade standard</option>
                  {grades.filter((grade) => grade.is_active).map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
                </select>
                <Button size="sm" type="submit">Enregistrer</Button>
              </div>
            </form>
          ))}
          <p className="text-xs text-muted-foreground">Un grade personnalisé remplace les permissions du rôle standard. Le choix « Grade standard » rétablit les droits du rôle employé. Les autorisations individuelles restent prises en compte.</p>
        </CardContent>
      </Card>
    </section>
  );
}

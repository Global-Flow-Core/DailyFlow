import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migrationDirectory = path.join(process.cwd(), "supabase", "migrations");
const roleMigration = readFileSync(
  path.join(migrationDirectory, "20261214160000_reconcile_standard_role_permissions.sql"),
  "utf8",
);
const rpcMigration = readFileSync(
  path.join(migrationDirectory, "20261214161000_align_rpc_permission_codes.sql"),
  "utf8",
);

function readDefaultGrants() {
  const block = roleMigration.match(
    /with default_grants\(role_code, permission_code\) as \(\s*values([\s\S]*?)\)\s*insert into public\.role_permissions/i,
  );
  if (!block) throw new Error("Default role grant list is missing.");
  return [...block[1].matchAll(/\('([^']+)'\s*,\s*'([^']+)'\)/g)].map(
    (match) => ({ role: match[1], permission: match[2] }),
  );
}

describe("sécurité des profils de rôle par défaut", () => {
  const grants = readDefaultGrants();
  const permissionsFor = (role: string) =>
    new Set(grants.filter((grant) => grant.role === role).map((grant) => grant.permission));

  it("remplace les anciens droits globaux au lieu d'ajouter seulement de nouveaux droits", () => {
    expect(roleMigration).toMatch(
      /delete from public\.role_permissions[\s\S]*r\.code in \('admin', 'manager', 'employee', 'viewer'\)/,
    );
  });

  it("n'accorde aucun droit financier, RH ou abonnement aux rôles non propriétaires", () => {
    const forbidden = [
      "finance.read",
      "finances.read",
      "finance.manage",
      "hr.manage",
      "subscription.read",
      "sales.manage",
      "inventory.manage",
    ];
    for (const role of ["admin", "manager", "employee", "viewer"]) {
      const granted = permissionsFor(role);
      for (const permission of forbidden) {
        expect(granted.has(permission), `${role} ne doit pas recevoir ${permission}`).toBe(false);
      }
    }
  });

  it("limite l'employé aux modules opérationnels sans annuaire client ni tableau de bord global", () => {
    const employee = permissionsFor("employee");
    expect([...employee].sort()).toEqual([
      "categories.read",
      "connect.read",
      "locations.read",
      "notifications.read",
      "products.read",
      "sales.create",
      "sales.read",
      "sales.update",
      "stock.read",
    ].sort());
    expect(employee.has("customers.read")).toBe(false);
    expect(employee.has("dashboard.read")).toBe(false);
    expect(employee.has("employees.read")).toBe(false);
  });

  it("conserve la gestion opérationnelle des stocks pour les managers, sans données financières", () => {
    const manager = permissionsFor("manager");
    expect(manager.has("stock.manage")).toBe(true);
    expect(manager.has("sales.update")).toBe(true);
    expect(manager.has("finances.read")).toBe(false);
  });
});

describe("alignement des autorisations SQL et des actions serveur", () => {
  it("utilise les codes granulaires pour les RPC de ventes, stock et rapports", () => {
    expect(rpcMigration).toContain("'sales.create'");
    expect(rpcMigration).toContain("'sales.update'");
    expect(rpcMigration).toContain("'stock.manage'");
    expect(rpcMigration).toContain("'finances.read'");
    expect(rpcMigration).toContain("'public.record_sale_payment(uuid,uuid,uuid,bigint,text,text)'::regprocedure");
  });

  it("protège l'enregistrement d'un paiement avec un droit financier distinct", () => {
    expect(rpcMigration).toMatch(/record_sale_payment[\s\S]*'finances\.read'/);
    const salesActions = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "sales.ts"),
      "utf8",
    );
    expect(salesActions).toContain(
      'if (!permissions.has("sales.update") || !permissions.has("finances.read"))',
    );
  });
});


describe("policies RLS et séparation des données financières", () => {
  const rlsMigration = readFileSync(
    path.join(migrationDirectory, "20261214162000_align_granular_rls_policies.sql"),
    "utf8",
  );

  it("aligne les tables opérationnelles sur les permissions granulaires", () => {
    expect(rlsMigration).toContain("'products.read'");
    expect(rlsMigration).toContain("'products.manage'");
    expect(rlsMigration).toContain("'customers.read'");
    expect(rlsMigration).toContain("'customers.manage'");
    expect(rlsMigration).toContain("'suppliers.read'");
    expect(rlsMigration).toContain("'suppliers.manage'");
    expect(rlsMigration).toContain("'stock.read'");
  });

  it("réserve les enregistrements financiers et les lignes de vente détaillées à finances.read", () => {
    for (const table of [
      "expenses",
      "other_revenues",
      "budgets",
      "invoices",
      "invoice_items",
      "invoice_payments",
      "sale_items",
      "sale_payments",
    ]) {
      expect(rlsMigration).toMatch(
        new RegExp(`create policy ${table}_select[\\s\\S]*?private\\.has_permission\\(organization_id, 'finances\\.read'\\)`),
      );
    }
  });

  it("n'interroge pas les lignes de vente détaillées pour les profils sans droit financier", () => {
    const salesPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "sales", "page.tsx"),
      "utf8",
    );
    expect(salesPage).toContain('if (canViewFinancials)');
    expect(salesPage).toContain('context.supabase.rpc("get_sales_financial_rows"');
    expect(salesPage).toContain("item_count: Number(sale.item_count)");
    expect(salesPage).not.toContain('.from("sale_items")');
    expect(salesPage).not.toMatch(/\.from\("sales"\)[\s\S]{0,180}total_minor|\.from\("sales"\)[\s\S]{0,180}paid_minor/);
  });
});

describe("sorties RPC et confidentialité financière", () => {
  const salesOutputMigration = readFileSync(
    path.join(migrationDirectory, "20261214172000_sales_rpc_financial_output_guard.sql"),
    "utf8",
  );

  it("masque les montants retournés par les RPC de vente sans finances.read", () => {
    expect(salesOutputMigration).toContain("private.has_permission(p_organization_id, ''finances.read'')");
    expect(salesOutputMigration).toContain("else null end");
    expect(salesOutputMigration).toContain("create_sale_draft");
    expect(salesOutputMigration).toContain("complete_sale");
  });

  it("désactive l'ancien RPC complete_sale à un seul argument", () => {
    expect(salesOutputMigration).toMatch(
      /revoke execute on function public\.complete_sale\(uuid\) from public, anon, authenticated/i,
    );
  });
});


describe("droits complets du créateur de l'entreprise", () => {
  const permissionHelper = readFileSync(
    path.join(process.cwd(), "src", "lib", "permissions.ts"),
    "utf8",
  );
  const organizationCreation = readFileSync(
    path.join(migrationDirectory, "20261208051328_create_organization_onboarding_rpc.sql"),
    "utf8",
  );
  const organizationPermissionMigration = readFileSync(
    path.join(migrationDirectory, "20261214100000_organization_role_permission_overrides.sql"),
    "utf8",
  );

  it("attribue la propriété et le rôle owner au compte qui crée l'entreprise", () => {
    expect(organizationCreation).toMatch(/v_user_id uuid := \(select auth\.uid\(\)\)/);
    expect(organizationCreation).toMatch(/insert into public\.organizations[\s\S]*owner_user_id[\s\S]*v_user_id/);
    expect(organizationCreation).toMatch(/insert into public\.organization_members[\s\S]*v_organization_id, v_user_id, v_owner_role_id, 'active'/);
  });

  it("accorde au propriétaire tous les codes de permissions du catalogue", () => {
    expect(permissionHelper).toMatch(/organization\?\.owner_user_id === userId/);
    expect(permissionHelper).toMatch(/from\("permissions"\)\.select\("code"\)/);
    expect(permissionHelper).toMatch(/return applyPersonalModulePermissions\\(expandPermissionAliases\\(\\[\\.\\.\\.\\(data \\?\\? \\[\\]\\)\\.map\\(\\(permission\\) => permission\\.code\\)/);
    expect(permissionHelper).toContain('result.add("finance.read")');
    expect(permissionHelper).toContain('result.add("finances.read")');
  });

  it("fait passer le contrôle central de permission pour le propriétaire, même si son rôle est personnalisé", () => {
    expect(organizationPermissionMigration).toMatch(/private\.is_org_owner\(p_organization_id\)\s+or exists/);
  });

  it("interdit de retirer les privilèges de propriétaire en personnalisant les rôles", () => {
    expect(permissionHelper).toContain("organization?.owner_user_id === userId");
    expect(organizationPermissionMigration).toMatch(/if not private\.is_org_owner\(p_organization_id\) then/);
    expect(organizationPermissionMigration).toMatch(/if v_role_code = 'owner' then[\s\S]*The owner role cannot be customized/);
  });
});


describe("calendrier partagé et agenda personnel", () => {
  const calendarMigration = readFileSync(
    path.join(migrationDirectory, "20261215170000_company_and_personal_calendars.sql"),
    "utf8",
  );

  it("accorde la lecture du calendrier aux profils actifs et la gestion collective à l'admin", () => {
    expect(calendarMigration).toContain("('calendar.read'");
    expect(calendarMigration).toContain("('calendar.manage'");
    expect(calendarMigration).toMatch(/r\.code = 'admin'[\s\S]*'calendar.read','calendar.manage'/);
    expect(calendarMigration).toMatch(/r\.code in \('manager','employee','viewer'\)[\s\S]*'calendar.read'/);
  });

  it("sépare les événements collectifs, assignés et personnels dans les règles RLS", () => {
    expect(calendarMigration).toMatch(/visibility = 'company'[\s\S]*private\.has_permission\(organization_id,'calendar\.read'\)/);
    expect(calendarMigration).toMatch(/visibility = 'assigned'[\s\S]*assigned_user_id = \(select auth\.uid\(\)\)/);
    expect(calendarMigration).toMatch(/visibility = 'personal'[\s\S]*created_by = \(select auth\.uid\(\)\)/);
  });

  it("réserve la création d'événements collectifs ou assignés à calendar.manage", () => {
    expect(calendarMigration).toMatch(/visibility in \('company','assigned'\)[\s\S]*private\.has_permission\(organization_id,'calendar\.manage'\)/);
    expect(calendarMigration).toMatch(/visibility = 'personal'[\s\S]*private\.has_permission\(organization_id,'calendar\.read'\)/);
  });

  it("ne permet de consulter les notifications que par leur destinataire", () => {
    expect(calendarMigration).toContain("using (recipient_id = (select auth.uid()))");
    expect(calendarMigration).toContain("with check (recipient_id = (select auth.uid()))");
  });
});


describe("navigation filtrée et protection des accès directs", () => {
  const grants = readDefaultGrants();
  const permissionsFor = (role: string) =>
    new Set(grants.filter((grant) => grant.role === role).map((grant) => grant.permission));
  const appLayout = readFileSync(
    path.join(process.cwd(), "src", "app", "(app)", "layout.tsx"),
    "utf8",
  );
  const navList = readFileSync(
    path.join(process.cwd(), "src", "components", "layout", "nav-list.tsx"),
    "utf8",
  );
  const permissionHelper = readFileSync(
    path.join(process.cwd(), "src", "lib", "permissions.ts"),
    "utf8",
  );

  it("ne transmet à la navigation que les modules autorisés par le rôle actif", () => {
    expect(appLayout).toMatch(
      /MODULES\.filter\(\(module\) => permissionCodes\.has\(moduleReadPermission\(module\.slug\)\)\)/,
    );
    expect(appLayout).toContain("<AppSidebar allowedModuleSlugs={navigationModuleSlugs} />");
    expect(appLayout).toContain("<MobileNav allowedModuleSlugs={navigationModuleSlugs} />");
    expect(navList).toContain(".filter((mod) => allowedModuleSlugs.includes(mod.slug))");
  });

  it("bloque une URL saisie directement lorsque le membre ne possède pas le droit de lecture", () => {
    expect(permissionHelper).toContain("if (!permissionCodes.has(moduleReadPermission(moduleSlug))) notFound()");
    for (const [route, moduleSlug] of [
      ["settings", "settings"],
      ["finances", "finances"],
      ["permissions", "permissions"],
    ] as const) {
      const page = readFileSync(
        path.join(process.cwd(), "src", "app", "(app)", route, "page.tsx"),
        "utf8",
      );
      expect(page).toContain(`await requireModuleReadPermission("${moduleSlug}")`);
    }
  });

  it("ne donne pas à l'employé les modules sensibles même si une URL est connue", () => {
    const employee = permissionsFor("employee");
    const calendarMigration = readFileSync(
      path.join(migrationDirectory, "20261215170000_company_and_personal_calendars.sql"),
      "utf8",
    );
    for (const moduleSlug of ["dashboard", "reports", "finances", "invoices", "expenses", "revenues", "budgets", "permissions", "subscription", "employees", "members", "settings"]) {
      expect(employee.has(`${moduleSlug}.read`), `L'employé ne doit pas ouvrir /${moduleSlug}`).toBe(false);
    }
    expect(employee.has("sales.read")).toBe(true);
    expect(employee.has("stock.read")).toBe(true);
    expect(calendarMigration).toMatch(/r\.code in \('manager','employee','viewer'\)[\s\S]*'calendar.read'/);
  });
});


describe("sécurité des catégories du catalogue", () => {
  const categoryRlsMigration = readFileSync(
    path.join(migrationDirectory, "20261215200000_align_category_rls_permissions.sql"),
    "utf8",
  );
  const categoryRoleGrants = readDefaultGrants();

  it("utilise les permissions categories.read et categories.manage dans les règles RLS", () => {
    expect(categoryRlsMigration).toContain("'categories.read'");
    expect(categoryRlsMigration).toContain("'categories.manage'");
    expect(categoryRlsMigration).not.toContain("'catalog.read'");
    expect(categoryRlsMigration).not.toContain("'catalog.manage'");
  });

  it("ne permet pas à un employé de modifier les catégories sans categories.manage", () => {
    const employee = new Set(categoryRoleGrants.filter((grant) => grant.role === "employee").map((grant) => grant.permission));
    expect(employee.has("categories.read")).toBe(true);
    expect(employee.has("categories.manage")).toBe(false);
    expect(categoryRlsMigration).toMatch(/for update[\s\S]*private\.has_permission\(organization_id, 'categories\.manage'\)/);
  });
});


describe("approvisionnements fournisseurs et annulation des ventes", () => {
  const supplierReceiptMigration = readFileSync(
    path.join(migrationDirectory, "20261215201000_supplier_linked_inventory_receipts.sql"),
    "utf8",
  );
  const saleCancellationMigration = readFileSync(
    path.join(migrationDirectory, "20261215202000_secure_draft_sale_cancellation.sql"),
    "utf8",
  );

  it("lie une entrée de stock à un fournisseur de la même entreprise", () => {
    expect(supplierReceiptMigration).toContain("inventory_movements_supplier_same_org_fk");
    expect(supplierReceiptMigration).toContain("private.has_permission(p_organization_id, 'stock.manage')");
    expect(supplierReceiptMigration).toContain("private.has_permission(p_organization_id, 'suppliers.read')");
    expect(supplierReceiptMigration).toContain("supplier_not_available");
    const inventoryAction = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "inventory.ts"),
      "utf8",
    );
    const stockPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "stock", "page.tsx"),
      "utf8",
    );
    expect(inventoryAction).toContain('rpc("record_supplier_inventory_purchase"');
    expect(stockPage).toContain('name="supplier_id"');
    expect(stockPage).toContain("supplierNames.get(movement.supplier_id)");
  });

  it("annule uniquement un brouillon non encaissé avec la permission sales.update", () => {
    expect(saleCancellationMigration).toContain("private.has_permission(p_organization_id, 'sales.update')");
    expect(saleCancellationMigration).toContain("v_sale.status <> 'draft'");
    expect(saleCancellationMigration).toContain("v_sale.paid_minor <> 0");
    const salesAction = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "sales.ts"),
      "utf8",
    );
    const salesPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "sales", "page.tsx"),
      "utf8",
    );
    expect(salesAction).toContain('rpc("void_sale_draft"');
    expect(salesPage).toContain("Annuler le brouillon");
    expect(salesPage).toContain("les paiements partiels sont suivis séparément");
  });
});


describe("gestion du cycle de vie du catalogue et des contacts", () => {
  it("expose les mises à jour du catalogue uniquement aux rôles qui ont les droits de gestion", () => {
    const catalogActions = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "catalog.ts"),
      "utf8",
    );
    const productsPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "products", "page.tsx"),
      "utf8",
    );
    const categoriesPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "categories", "page.tsx"),
      "utf8",
    );
    expect(catalogActions).toContain('permissions.has("products.manage")');
    expect(catalogActions).toContain('permissions.has("categories.manage")');
    expect(catalogActions).toContain('from("products").update');
    expect(catalogActions).toContain('from("product_categories").update');
    expect(productsPage).toContain("Modifier le produit");
    expect(categoriesPage).toContain("Modifier");
  });

  it("permet de mettre à jour ou désactiver les fiches clients et fournisseurs avec leurs permissions dédiées", () => {
    const crmActions = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "crm.ts"),
      "utf8",
    );
    const customersPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "customers", "page.tsx"),
      "utf8",
    );
    const suppliersPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "suppliers", "page.tsx"),
      "utf8",
    );
    expect(crmActions).toContain('permissions.has("customers.manage")');
    expect(crmActions).toContain('permissions.has("suppliers.manage")');
    expect(crmActions).toContain('from("customers").update');
    expect(crmActions).toContain('from("suppliers").update');
    expect(customersPage).toContain("Modifier la fiche");
    expect(suppliersPage).toContain("Modifier la fiche");
  });
});


describe("seuils d'alerte de stock", () => {
  const thresholdMigration = readFileSync(
    path.join(migrationDirectory, "20261215204000_product_low_stock_thresholds.sql"),
    "utf8",
  );

  it("stocke un seuil positif ou nul par produit et autorise sa modification par products.manage", () => {
    expect(thresholdMigration).toContain("low_stock_threshold numeric(14,3) not null default 0");
    expect(thresholdMigration).toContain("grant update (low_stock_threshold) on public.products to authenticated");
    const catalogActions = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "catalog.ts"),
      "utf8",
    );
    expect(catalogActions).toContain("low_stock_threshold: lowStockThreshold");
    expect(catalogActions).toContain('permissions.has("products.manage")');
  });

  it("affiche les alertes lorsque la quantité disponible atteint le seuil configuré", () => {
    const stockPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "stock", "page.tsx"),
      "utf8",
    );
    const productPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "products", "page.tsx"),
      "utf8",
    );
    expect(stockPage).toContain("Alertes de stock faible");
    expect(stockPage).toContain('available <= Number(product.low_stock_threshold)');
    expect(productPage).toContain('name="low_stock_threshold"');
  });
});


describe("retours et remboursements des ventes", () => {
  const returnMigration = readFileSync(
    path.join(migrationDirectory, "20261215205000_full_sale_returns_and_stock_reintegration.sql"),
    "utf8",
  );

  it("enregistre un retour unique, rembourse les paiements confirmés et réintègre le stock", () => {
    expect(returnMigration).toContain("sale_returns_one_per_sale");
    expect(returnMigration).toContain("private.has_permission(p_organization_id, 'sales.update')");
    expect(returnMigration).toContain("private.has_permission(p_organization_id, 'finances.read')");
    expect(returnMigration).toContain("set status = 'refunded'");
    expect(returnMigration).toContain("movement_type");
    expect(returnMigration).toContain("'return'");
    expect(returnMigration).toContain("set status = 'refunded'");
  });

  it("ne présente le retour intégral qu'aux utilisateurs ayant les droits de mise à jour et de lecture financière", () => {
    const salesAction = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "sales.ts"),
      "utf8",
    );
    const salesPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "sales", "page.tsx"),
      "utf8",
    );
    expect(salesAction).toContain('rpc("refund_completed_sale"');
    expect(salesAction).toContain('permissions.has("finances.read")');
    expect(salesPage).toContain("Retour intégral / remboursement");
    expect(salesPage).toContain("canUpdate && canViewFinancials");
  });
});


describe("remises et taxes sur les lignes de vente", () => {
  const pricingMigration = readFileSync(
    path.join(migrationDirectory, "20261215206000_sale_line_discounts_and_taxes.sql"),
    "utf8",
  );

  it("calcule remises, taxes et totaux côté serveur avant validation du stock", () => {
    expect(pricingMigration).toContain("v_discount_minor := round");
    expect(pricingMigration).toContain("v_tax_minor := round");
    expect(pricingMigration).toContain("v_subtotal_minor - v_discount_total_minor + v_tax_total_minor");
    expect(pricingMigration).toContain("sale_line_price_or_product_invalid");
    expect(pricingMigration).toContain("finance_permission_required");
  });

  it("réserve les réglages de prix aux utilisateurs autorisés et calcule une estimation cohérente dans le formulaire", () => {
    const composer = readFileSync(
      path.join(process.cwd(), "src", "components", "sales", "sale-composer.tsx"),
      "utf8",
    );
    const salesAction = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "sales.ts"),
      "utf8",
    );
    const salesPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "sales", "page.tsx"),
      "utf8",
    );
    expect(composer).toContain("canAdjustPricing");
    expect(composer).toContain("Remise %");
    expect(composer).toContain("Taxe %");
    expect(salesAction).toContain("discount_percent: item.discountPercent");
    expect(salesAction).toContain("tax_percent: item.taxPercent");
    expect(salesPage).toContain("canAdjustPricing={canViewFinancials}");
  });
});


describe("transferts de stock entre établissements", () => {
  const transferMigration = readFileSync(
    path.join(migrationDirectory, "20261215207000_secure_inter_location_stock_transfers.sql"),
    "utf8",
  );

  it("effectue le retrait et l'entrée de stock dans une transaction unique", () => {
    expect(transferMigration).toContain("private.has_permission(p_organization_id, 'stock.manage')");
    expect(transferMigration).toContain("private.can_access_location(p_source_location_id)");
    expect(transferMigration).toContain("private.can_access_location(p_destination_location_id)");
    expect(transferMigration).toContain("'transfer_out'");
    expect(transferMigration).toContain("'transfer_in'");
    expect(transferMigration).toContain("insufficient_stock");
    expect(transferMigration).toContain("inventory_transfers_distinct_locations");
  });

  it("propose les établissements accessibles et protège le transfert côté serveur", () => {
    const inventoryAction = readFileSync(
      path.join(process.cwd(), "src", "app", "actions", "inventory.ts"),
      "utf8",
    );
    const stockPage = readFileSync(
      path.join(process.cwd(), "src", "app", "(app)", "stock", "page.tsx"),
      "utf8",
    );
    expect(inventoryAction).toContain('rpc("transfer_inventory_between_locations"');
    expect(inventoryAction).toContain("context.locations.find");
    expect(stockPage).toContain("Transférer du stock");
    expect(stockPage).toContain('name="destination_location_id"');
  });
});

import { useState } from "react";
import { Bell, CheckCircle2, Info, Plus, Settings, Trash2 } from "lucide-react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationDialog,
  DataTable,
  DatePicker,
  DropdownMenu,
  EmptyState,
  ErrorState,
  FieldWrapper,
  FileUploader,
  Input,
  PageHeader,
  Pagination,
  PasswordInput,
  ProgressBar,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  SuccessMessage,
  Tabs,
  Textarea,
  Tooltip,
  useToast,
  type ComplaintStatusKey,
} from "@/components/ui";

const SWATCHES = [
  { name: "Deep Navy", hex: "#142C3B", swatch: "bg-navy", usage: "Headings, Admin Sidebar, Footer" },
  { name: "Infrastructure Teal", hex: "#176B65", swatch: "bg-primary", usage: "Primary Actions, Active States" },
  { name: "Background", hex: "#F4F6F5", swatch: "bg-background border", usage: "Page Canvas" },
  { name: "White Surface", hex: "#FFFFFF", swatch: "bg-card border", usage: "Cards, Inputs, Modals" },
  { name: "Amber", hex: "#E7A83E", swatch: "bg-amber-civic", usage: "In-Progress, Warnings" },
  { name: "Charcoal", hex: "#263746", swatch: "bg-charcoal", usage: "Body Copy" },
  { name: "Muted Grey", hex: "#718096", swatch: "bg-muted-foreground", usage: "Secondary Text, Captions" },
  { name: "Error Red", hex: "#C84A4A", swatch: "bg-destructive", usage: "Validation, Destructive Actions" },
];

interface DemoRow {
  id: string;
  title: string;
  category: string;
  zone: string;
  status: ComplaintStatusKey;
}

const DEMO_ROWS: DemoRow[] = [
  { id: "IG-2026-00001", title: "Deep pothole near Main Blvd", category: "Pothole", zone: "Sector C", status: "in_progress" },
  { id: "IG-2026-00002", title: "Blocked storm drain grate", category: "Blocked Drain", zone: "Zone 4", status: "assigned" },
  { id: "IG-2026-00003", title: "Damaged manhole cover", category: "Broken Manhole", zone: "Sector A", status: "verified" },
  { id: "IG-2026-00004", title: "Surface waterlogging after rain", category: "Waterlogging", zone: "Zone 2", status: "submitted" },
];

export function DesignSystemPage() {
  const { pushToast } = useToast();
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);

  const pageSize = 2;
  const pagedRows = DEMO_ROWS.slice((page - 1) * pageSize, page * pageSize);

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <PageHeader
        title="InfraGuard Design System"
        description="Light-first civic visual identity, accessible component primitives, and motion standards shared across Public, Citizen, Administrator, and Worker interfaces."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Design System" }]}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                pushToast({
                  title: "Design System Verified",
                  description: "Accessible aria-live toast notifications are active.",
                  tone: "success",
                })
              }
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              Test Toast
            </Button>
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              Open Dialog
            </Button>
          </>
        }
      />

      {/* 1. Colors & Typography */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-navy">1. Color Palette &amp; Typography</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SWATCHES.map((item) => (
            <div key={item.name} className="rounded-lg border bg-card p-3.5 shadow-civic">
              <div className={`h-12 w-full rounded-md ${item.swatch}`} />
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-navy">{item.name}</span>
                <code className="text-xs text-muted-foreground">{item.hex}</code>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.usage}</p>
            </div>
          ))}
        </div>

        <Card className="shadow-civic">
          <CardContent className="grid gap-4 p-6 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Headings — Plus Jakarta Sans
              </p>
              <h1 className="text-3xl font-bold">Page Title (30px / Bold)</h1>
              <h2 className="text-2xl font-bold">Section Heading (24px / Bold)</h2>
              <h3 className="text-lg font-semibold">Card Title (18px / Semibold)</h3>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Body — Inter
              </p>
              <p className="text-base text-charcoal">
                Body Regular (16px): Designed for everyday citizen readability and field clarity.
              </p>
              <p className="text-sm text-charcoal">
                Interface Default (14px): Used across tables, forms, and operational controls.
              </p>
              <p className="text-xs text-muted-foreground">
                Caption / Metadata (12px): Timestamps, helper text, and secondary labels.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 2. Buttons, Badges & Progress */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-navy">2. Buttons, Status Badges &amp; Progress</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Button Variants</CardTitle>
              <CardDescription>Tactile feedback with accessible focus states</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2.5">
              <Button>Primary Action</Button>
              <Button variant="navy">Navy Action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button isLoading>Saving</Button>
              <Tooltip content="Add new record">
                <Button size="icon" aria-label="Add new record">
                  <Plus className="h-4 w-4" />
                </Button>
              </Tooltip>
              <Tooltip content="Settings">
                <Button size="icon" variant="outline" aria-label="Settings">
                  <Settings className="h-4 w-4" />
                </Button>
              </Tooltip>
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Status Badges &amp; Progress</CardTitle>
              <CardDescription>Consistent complaint lifecycle color language</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <StatusBadge status="submitted" />
                <StatusBadge status="under_review" />
                <StatusBadge status="assigned" />
                <StatusBadge status="in_progress" />
                <StatusBadge status="verified" />
                <StatusBadge status="resolved" />
                <StatusBadge status="rejected" />
                <Badge variant="outline">Neutral Tag</Badge>
              </div>
              <div className="space-y-3">
                <ProgressBar value={78} label="Monthly Drainage Clearance Target" />
                <ProgressBar value={45} label="Road Resurfacing Queue" tone="amber" />
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3. Form Controls & File Uploader */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-navy">3. Form Controls &amp; File Uploader</h2>
        <Card className="shadow-civic">
          <CardContent className="grid gap-5 p-6 md:grid-cols-2">
            <FieldWrapper id="ds-title" label="Complaint Title" required helperText="Keep it concise and specific.">
              <Input id="ds-title" placeholder="e.g., Collapsed drain grate near Sector B" />
            </FieldWrapper>

            <FieldWrapper id="ds-password" label="Account Password" required>
              <PasswordInput id="ds-password" placeholder="Enter password" defaultValue="InfraGuard2026" />
            </FieldWrapper>

            <FieldWrapper id="ds-search" label="Search Input">
              <SearchInput
                id="ds-search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onClear={() => setSearchText("")}
                placeholder="Search by IG-2026-00001..."
              />
            </FieldWrapper>

            <FieldWrapper id="ds-category" label="Issue Category" required>
              <Select
                id="ds-category"
                defaultValue="pothole"
                options={[
                  { value: "pothole", label: "Road Pothole" },
                  { value: "blocked_drain", label: "Blocked Storm Drain" },
                  { value: "broken_manhole", label: "Broken Manhole" },
                  { value: "waterlogging", label: "Waterlogging" },
                ]}
              />
            </FieldWrapper>

            <FieldWrapper id="ds-date" label="Target Inspection Date">
              <DatePicker id="ds-date" defaultValue="2026-12-28" />
            </FieldWrapper>

            <FieldWrapper
              id="ds-error"
              label="Validation Error Example"
              error="Please provide a valid street address or landmark."
            >
              <Input id="ds-error" hasError defaultValue="??" />
            </FieldWrapper>

            <div className="md:col-span-2">
              <FieldWrapper id="ds-desc" label="Detailed Description">
                <Textarea
                  id="ds-desc"
                  placeholder="Describe the road damage or drainage obstruction and any immediate safety hazards..."
                />
              </FieldWrapper>
            </div>

            <div className="md:col-span-2">
              <FileUploader id="ds-upload" />
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 4. Tabs, Dropdowns, DataTable & Pagination */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-navy">4. Tabs, Dropdowns, Table &amp; Pagination</h2>
          <DropdownMenu
            triggerLabel="Quick Actions"
            align="right"
            items={[
              {
                id: "info",
                label: "Show Info Toast",
                icon: <Info className="h-4 w-4 text-primary" />,
                onSelect: () =>
                  pushToast({ title: "Status Checked", description: "Dropdown action triggered.", tone: "info" }),
              },
              {
                id: "verify",
                label: "Mark Preview Verified",
                icon: <CheckCircle2 className="h-4 w-4 text-primary" />,
                onSelect: () =>
                  pushToast({ title: "Marked Verified", tone: "success" }),
              },
              {
                id: "delete",
                label: "Open Confirm Dialog",
                icon: <Trash2 className="h-4 w-4" />,
                destructive: true,
                onSelect: () => setDialogOpen(true),
              },
            ]}
          />
        </div>

        <Tabs
          items={[
            {
              id: "table",
              label: "Data Table & Pagination",
              content: (
                <div className="space-y-4">
                  <DataTable
                    caption="Sample civic complaint table"
                    data={pagedRows}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: "id", header: "Complaint ID", render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.id}</span> },
                      { key: "title", header: "Issue", render: (r) => r.title },
                      { key: "category", header: "Category", render: (r) => r.category },
                      { key: "zone", header: "Zone", render: (r) => r.zone },
                      { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
                    ]}
                  />
                  <Pagination
                    currentPage={page}
                    totalPages={Math.ceil(DEMO_ROWS.length / pageSize)}
                    onPageChange={setPage}
                  />
                </div>
              ),
            },
            {
              id: "states",
              label: "Feedback & Loading States",
              content: (
                <div className="space-y-4">
                  <SuccessMessage
                    title="Repair verification recorded"
                    description="Citizen notification and immutable status history entry created."
                  />
                  <ErrorState
                    title="Unable to sync location"
                    message="GPS permission was denied. You can still pin the location manually on the map."
                    onRetry={() =>
                      pushToast({ title: "Retry triggered", tone: "warning" })
                    }
                  />
                  <EmptyState
                    title="No archived reports"
                    description="Resolved and verified complaints older than 90 days appear here."
                    actionLabel="Refresh list"
                    onAction={() => pushToast({ title: "List refreshed", tone: "info" })}
                  />
                  <Card className="p-5 shadow-civic">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Loading Skeleton Example
                    </p>
                    <div className="space-y-2.5">
                      <Skeleton className="h-5 w-1/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                    </div>
                  </Card>
                </div>
              ),
            },
          ]}
        />
      </section>

      <ConfirmationDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onConfirm={() =>
          pushToast({
            title: "Action Confirmed",
            description: "The confirmation dialog executed cleanly.",
            tone: "success",
          })
        }
        title="Confirm Maintenance Assignment?"
        description="This will notify the selected field worker and update the complaint status to Assigned."
        confirmLabel="Confirm Assignment"
      />
    </PageTransition>
  );
}

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

interface DashboardShellLayoutProps {
  roleLabel: string;
  title: string;
  description: string;
  children?: ReactNode;
}

export function DashboardShellLayout({
  roleLabel,
  title,
  description,
  children,
}: DashboardShellLayoutProps) {
  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            Back to Foundation Overview
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="mb-2">
            <Badge variant="secondary">{roleLabel} Workspace</Badge>
          </div>
          <CardTitle className="text-2xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {children ?? (
            <p className="text-sm text-muted-foreground">
              This role module is scaffolded and wired into the router and centralized API client.
              Full interactive workflows for this role will be implemented in subsequent phases.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

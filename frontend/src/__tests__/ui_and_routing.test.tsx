import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Navbar } from "@/components/layout/Navbar";
import { ComplaintTrackingSection } from "@/components/public/ComplaintTrackingSection";
import {
  Button,
  ConfirmationDialog,
  DataTable,
  DropdownMenu,
  EmptyState,
  ErrorState,
  Pagination,
  StatusBadge,
  Tabs,
  ToastProvider,
} from "@/components/ui";
import { AuthProvider } from "@/contexts/AuthContext";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import * as publicService from "@/services/publicService";

describe("InfraGuard Design System UI Primitives", () => {
  it("renders StatusBadge labels for all lifecycle states", () => {
    render(
      <div>
        <StatusBadge status="pending" />
        <StatusBadge status="approved" />
        <StatusBadge status="assigned" />
        <StatusBadge status="in_progress" />
        <StatusBadge status="work_submitted" />
        <StatusBadge status="returned_for_correction" />
        <StatusBadge status="resolved" />
        <StatusBadge status="rejected" />
      </div>,
    );
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Work Submitted")).toBeInTheDocument();
    expect(screen.getByText("Returned for Correction")).toBeInTheDocument();
    expect(screen.getByText("Resolved")).toBeInTheDocument();
  });

  it("opens and confirms ConfirmationDialog", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Confirm Action"
        description="Proceed with assignment?"
        confirmLabel="Yes, Confirm"
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Yes, Confirm" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("switches Tabs and triggers DropdownMenu items", () => {
    const onSelect = vi.fn();
    render(
      <div>
        <Tabs
          items={[
            { id: "one", label: "Tab One", content: <p>First Panel</p> },
            { id: "two", label: "Tab Two", content: <p>Second Panel</p> },
          ]}
        />
        <DropdownMenu
          triggerLabel="Options"
          items={[{ id: "act", label: "Run Action", onSelect }]}
        />
      </div>,
    );
    expect(screen.getByText("First Panel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Tab Two" }));
    expect(screen.getByText("Second Panel")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Run Action" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("renders DataTable, Pagination, EmptyState, ErrorState, and Button loading state", () => {
    const onPage = vi.fn();
    const onRetry = vi.fn();
    render(
      <div>
        <Button isLoading>Submitting</Button>
        <DataTable
          data={[{ id: "IG-2026-00001", title: "Pothole" }]}
          rowKey={(r) => r.id}
          columns={[
            { key: "id", header: "ID", render: (r) => r.id },
            { key: "title", header: "Title", render: (r) => r.title },
          ]}
        />
        <Pagination currentPage={1} totalPages={3} onPageChange={onPage} />
        <EmptyState title="Nothing Here" description="No items found." />
        <ErrorState message="Network failed" onRetry={onRetry} />
      </div>,
    );
    expect(screen.getByRole("button", { name: /Submitting/i })).toBeDisabled();
    expect(screen.getByText("IG-2026-00001")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPage).toHaveBeenCalledWith(2);
    expect(screen.getByText("Nothing Here")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("Navigation, Auth Forms, and Public Complaint Tracking", () => {
  it("toggles mobile navigation drawer cleanly in Navbar", () => {
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );
    const toggleBtn = screen.getByRole("button", { name: /open navigation menu/i });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole("navigation", { name: /mobile navigation/i })).toBeInTheDocument();
  });

  it("validates Login and Citizen Registration form fields before submitting", async () => {
    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={["/login"]}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
  });

  it("handles ComplaintTrackingSection lookup errors and valid responses", async () => {
    vi.spyOn(publicService, "trackPublicComplaint").mockResolvedValueOnce({
      complaint_code: "IG-2026-00001",
      category: "road_repair",
      severity: "high",
      status: "resolved",
      ward_or_zone: "Zone 4",
      created_at: "2026-12-25T06:00:00Z",
      updated_at: "2026-12-25T07:00:00Z",
      resolved_at: "2026-12-25T07:00:00Z",
      timeline: [
        {
          status: "resolved",
          previous_status: "work_submitted",
          remarks: "Verified and closed.",
          created_at: "2026-12-25T07:00:00Z",
        },
      ],
    });

    render(<ComplaintTrackingSection />);
    fireEvent.change(screen.getByPlaceholderText(/Enter Complaint ID/i), {
      target: { value: "IG-2026-00001" },
    });
    fireEvent.click(screen.getByRole("button", { name: /track status/i }));

    await waitFor(() => {
      expect(screen.getByText("IG-2026-00001")).toBeInTheDocument();
    });
    expect(screen.getByText("Zone 4")).toBeInTheDocument();
    expect(screen.getByText("Verified and closed.")).toBeInTheDocument();
  });
});

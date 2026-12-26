import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import type { AdminOverviewData } from "@/services/adminService";

const CIVIC_COLORS = ["#176B65", "#142C3B", "#E7A83E", "#263746", "#718096", "#C84A4A"];

export function AdminAnalyticsCharts({ charts }: { charts: AdminOverviewData["charts"] }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Complaints by Category */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Complaints by Category</CardTitle>
          <CardDescription>Live breakdown across road, drainage, and other issues</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.by_category}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E1" />
              <XAxis dataKey="category" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="count" name="Complaints" fill="#176B65" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* 2. Complaint Status Distribution */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Complaint Status Distribution</CardTitle>
          <CardDescription>Current lifecycle distribution across all reports</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {charts.by_status.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No complaints recorded in selected range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.by_status}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {charts.by_status.map((_, idx) => (
                    <Cell key={idx} fill={CIVIC_COLORS[idx % CIVIC_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* 3. Monthly Reporting Trends */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Monthly Reporting Trends</CardTitle>
          <CardDescription>Total submitted reports per month</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {charts.monthly_trends.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No monthly data yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthly_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E1" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Reports"
                  stroke="#142C3B"
                  fill="#176B65"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* 4. Resolution Trends */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Resolution Trends</CardTitle>
          <CardDescription>Submitted versus verified resolved complaints</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {charts.monthly_trends.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No resolution trend data yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.monthly_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E1" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="total" name="Submitted" stroke="#142C3B" strokeWidth={2} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#176B65" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* 5. Worker Workload */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Worker Workload</CardTitle>
          <CardDescription>Active vs completed maintenance tasks per worker</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {charts.worker_workload.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No active maintenance workers yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.worker_workload}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E1" />
                <XAxis dataKey="worker_name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="active" name="Active Tasks" fill="#E7A83E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#176B65" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* 6. Road vs Drainage Reports */}
      <Card className="shadow-civic">
        <CardHeader>
          <CardTitle className="text-base">Road vs Drainage Reports</CardTitle>
          <CardDescription>Comparison of primary infrastructure domains</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.road_vs_drainage}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE3E1" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="count" name="Reports" fill="#142C3B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

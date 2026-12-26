import {
  LayoutDashboard,
  Users,
  UserPlus,
  Bus,
  Wallet,
  CalendarCheck,
  BookOpen,
  GraduationCap,
  BarChart3,
  Settings,
  ShieldCheck,
  History,
  Home,
  FileUp,
  ClipboardList,
  ReceiptText,
  BookMarked,
  Banknote,
  PiggyBank,
  IdCard,
  Trophy,
} from "lucide-react";
import type { Permission } from "@/lib/roles";

export type NavItem = {
  label: string;
  to: string;
  icon: typeof Home;
  permission: Permission;
  soon?: boolean;
  exact?: boolean;
};

export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        to: "/dashboard",
        icon: LayoutDashboard,
        permission: "dashboard.admin",
        exact: true,
      },
    ],
  },
  {
    title: "People",
    items: [
      { label: "Students", to: "/students", icon: Users, permission: "students.view" },
      { label: "New Admission", to: "/students/new", icon: UserPlus, permission: "students.manage" },
      { label: "Bulk Upload", to: "/students/import", icon: FileUp, permission: "students.manage" },
      { label: "Enquiries", to: "/enquiries", icon: ClipboardList, permission: "enquiries.manage" },
      { label: "Teachers", to: "/teachers", icon: GraduationCap, permission: "teachers.view" },
      { label: "New Teacher", to: "/teachers/new", icon: UserPlus, permission: "teachers.manage" },
      { label: "ID Cards", to: "/id-cards", icon: IdCard, permission: "students.view" },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Fees & Receipts", to: "/fees", icon: Wallet, permission: "fees.view", exact: true },
      { label: "Due List", to: "/fees/dues", icon: ReceiptText, permission: "fees.view" },
      { label: "Book List", to: "/fees/books", icon: BookMarked, permission: "fees.view" },
      { label: "Salaries", to: "/salaries", icon: Banknote, permission: "salaries.manage" },
      { label: "Expenses", to: "/expenses", icon: PiggyBank, permission: "expenses.manage" },
      { label: "Transport", to: "/transport", icon: Bus, permission: "transport.view" },
      { label: "Attendance", to: "/attendance", icon: CalendarCheck, permission: "attendance.view" },
      { label: "Homework", to: "/homework", icon: BookOpen, permission: "homework.view" },
      { label: "Exams", to: "/exams", icon: GraduationCap, permission: "exams.view" },
      { label: "Results", to: "/results", icon: Trophy, permission: "exams.view" },
      { label: "Reports", to: "/reports", icon: BarChart3, permission: "reports.view" },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Accounts & Roles", to: "/users", icon: ShieldCheck, permission: "users.manage" },
      { label: "Activity Trail", to: "/activity", icon: History, permission: "activity.view" },
      { label: "Settings", to: "/settings", icon: Settings, permission: "settings.manage" },
    ],
  },
];

export const PORTAL_NAV: NavGroup[] = [
  {
    title: "My Portal",
    items: [
      { label: "Home", to: "/portal", icon: Home, permission: "portal.view", exact: true },
    ],
  },
];

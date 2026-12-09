import type { Metadata } from 'next';
import { AdminPortal } from '@/components/admin/AdminPortal';

export const metadata: Metadata = {
  title: 'Admin Portal — HydCircle',
  description:
    'Staff moderation, role management, channel oversight, and audit logging for HydCircle.',
};

export default function AdminPage() {
  return <AdminPortal />;
}

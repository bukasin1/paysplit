import { routes } from '@/lib/routes';
import { redirect } from 'next/navigation';

export default function AdminIndex() {
  redirect(routes.admin.overview);
}

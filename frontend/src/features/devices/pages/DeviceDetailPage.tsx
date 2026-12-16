import { useNavigate, useParams } from 'react-router-dom';
import { Page } from '@/shared/ui/Page';
import { DeviceDetailDrawer } from '../components/DeviceDetailDrawer';

/**
 * Route riêng /devices/:deviceId — mở Drawer chi tiết từ URL để chia sẻ liên kết (FE-02).
 * Đóng Drawer → quay về /devices.
 */
export default function DeviceDetailPage() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();
  return (
    <Page>
      <DeviceDetailDrawer deviceId={deviceId ?? null} onClose={() => navigate('/devices')} />
    </Page>
  );
}

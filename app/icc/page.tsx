import type { Metadata } from 'next';
import ICCApp from '@/app/components/icc/ICCApp';

export const metadata: Metadata = {
  title: 'ICC Profile Analyzer — 3D-LUT Lab Viewer',
  description: 'Visualise scanner / monitor / printer ICC profile 3D-LUT data in CIE Lab colour space.',
};

export default function ICCPage() {
  return <ICCApp />;
}

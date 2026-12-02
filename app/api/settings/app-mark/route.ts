import { serveSettingImage } from '@/lib/setting-image'

export async function GET() {
  return serveSettingImage('markId')
}

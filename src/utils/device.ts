import { UAParser } from 'ua-parser-js';

export interface DeviceInfo {
  device: string;
  browser: string;
  os: string;
}

export function parseDeviceInfo(userAgent?: string): DeviceInfo {
  if (!userAgent) {
    return { device: 'Unknown', browser: 'Unknown', os: 'Unknown' };
  }

  const parser = new UAParser(userAgent);
  const result = parser.getResult();

  const device =
    result.device.vendor
      ? `${result.device.vendor} ${result.device.model || ''}`.trim()
      : result.device.type || 'Desktop';

  const browser = result.browser.name
    ? `${result.browser.name} ${result.browser.version || ''}`.trim()
    : 'Unknown Browser';

  const os = result.os.name
    ? `${result.os.name} ${result.os.version || ''}`.trim()
    : 'Unknown OS';

  return { device, browser, os };
}

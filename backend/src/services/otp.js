import crypto from 'node:crypto';
import { config } from '../config.js';

export const createOtp = () => String(crypto.randomInt(1000, 10000));

// MOCK: no SMS is sent and nothing is paid. The OTP is printed in the terminal
// and returned, so the app can show it on screen while testing.
// LATER: call the real SMS provider here for another OTP_MODE and return {}.
export async function sendOtp(mobile, code, purpose) {
  if (config.otpMode === 'mock') {
    console.log(`[MOCK SMS] to ******${mobile.slice(-4)}: ${purpose} OTP is ${code}`);
    return { mock_otp: code };
  }
  throw new Error(`OTP_MODE "${config.otpMode}" is not set up yet`);
}

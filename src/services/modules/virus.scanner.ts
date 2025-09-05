import { statSync, createReadStream } from 'fs';
import { AppError } from '@/utils/tools/appError';
import path from 'path';
import { simpleLogger } from '@/utils/helpers/simpleLogger';

export class VirusScanner {
  // Keeping for compatibility, but not used right now
  // This is a simulated virus scanner that performs basic heuristic checks
  // Uncomment the SCAN_COMMAND and implement actual scanning logic if needed
  
  //private readonly SCAN_COMMAND = process.env.ANTIVIRUS_COMMAND || 'simulated-scan';

  //FOR STANDARD ANTIVIRUS SCANNING, USE THE CLAMAV VERSION BELOW
  // This version uses basic heuristics to determine if a file is potentially unsafe
    /**
     * Scans a file for potential viruses or unsafe content using basic heuristics.
     * This is a simulated scan and does not use an actual antivirus engine.
     * @param filePath Path to the file to be scanned
     * @returns Promise resolving to true if the file is safe, false if unsafe
     */

  public async scanFile(filePath: string): Promise<boolean> {
    try {
      // ===== Basic Heuristic Checks =====

      // 1. Check file size limit (e.g., max 100MB)
      const stats = statSync(filePath);
      const maxSizeInBytes = 100 * 1024 * 1024; // 100MB
      if (stats.size > maxSizeInBytes) {
        console.warn('File too large, flagged as unsafe.');
        return false;
      }

      // 2. Check for suspicious extensions
      const unsafeExtensions = ['.exe', '.bat', '.cmd', '.sh', '.js'];
      const ext = path.extname(filePath).toLowerCase();
      if (unsafeExtensions.includes(ext)) {
        console.warn(`Suspicious file extension (${ext}), flagged as unsafe.`);
        return false;
      }

      // 3. Optional: Check for binary content
      const stream = createReadStream(filePath, { start: 0, end: 1024 });
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      const header = Buffer.concat(chunks).toString('utf8');
      const nonTextRatio = header.split('').filter(c => c.charCodeAt(0) < 32 && c !== '\n' && c !== '\r').length / header.length;
      if (nonTextRatio > 0.3) {
        console.warn('File appears to contain non-text binary data, flagged as unsafe.');
        return false;
      }

      // Passed all checks
      return true;
    } catch (error: any) {
      simpleLogger.error('Simulated virus scan failed:', error);
      throw AppError.UnprocessableEntity('File scanning failed'); 
    }
  }

  public async scanBuffer(buffer: Buffer): Promise<boolean> {
    try {
      // 1. Check size
      if (buffer.length > 100 * 1024 * 1024) { // 100MB
        return false;
      }

      // 2. Check for suspicious binary patterns
      const nonTextRatio = buffer.slice(0, 1024)
        .toString('utf8')
        .split('')
        .filter(c => c.charCodeAt(0) < 32 && c !== '\n' && c !== '\r')
        .length / Math.min(buffer.length, 1024);
      
      return nonTextRatio <= 0.3;
    } catch (error) {
      console.error('Buffer scan failed:', error);
      return false;
    }
  }

}


/** 
 * @description THIS VERSION OF ANTI VIRUS USES CLAMAV TO PERFORM ACTUAL VIRUS SCANS
 * USING CLAMAV IS RECOMMENDED FOR PRODUCTION USE
 * HOWEVER, IT REQUIRES CLAMAV TO BE INSTALLED AND CONFIGURED ON THE SERVER OR CONTAINER
 * @note THIS CODE IS NOT USED IN THE CURRENT IMPLEMENTATION
 * IT IS KEPT HERE FOR REFERENCE AND FUTURE USE IF NEEDED
*/
//import { promisify } from 'util';
//import { exec } from 'child_process';
//import { AppError } from '@/utils/tools/appError';

//clamav

//const execAsync = promisify(exec);

//export class VirusScanner {
//  private readonly SCAN_COMMAND = process.env.ANTIVIRUS_COMMAND || 'clamscan --no-summary';

//  public async scanFile(filePath: string): Promise<boolean> {
//    try {
//      const { stdout, stderr } = await execAsync(`${this.SCAN_COMMAND} "${filePath}"`);
      
//      if (stderr) {
//        console.error('Virus scan error:', stderr);
//        return false;
//      }

      // ClamAV returns 0 if clean, 1 if virus found
//      return !stdout.includes('FOUND');
//    } catch (error: any) {
//      if (error.code === 1) {
        // Virus found
//        return false;
//      }
//      console.error('Virus scan failed:', error);
//      throw AppError.UnprocessableEntity('File scanning failed');
//    }
//  }
//} 

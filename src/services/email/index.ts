import { ResendEmailService } from '@/services/email/resend.service';
import { IEmailService } from '@/types/config/EmailConfig.type';

let emailService: IEmailService;

export function getEmailService(): IEmailService {
  if (!emailService) {
    emailService = new ResendEmailService();
  }
  return emailService;
}
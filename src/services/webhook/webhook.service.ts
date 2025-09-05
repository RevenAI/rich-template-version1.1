import { IBusinessOwner, ICustomer, IStaff, IAdmin } from "@/types/users/IUsers.type";

// Create a type that satisfies Record<string, unknown> constraint
type UserModelType = (IBusinessOwner | ICustomer | IStaff | IAdmin) & Record<string, unknown>;

/**
 * Service class for handling webhook-related operations
 */
class WebhookServices {


}

export const webhookServices = new WebhookServices();
export default WebhookServices;
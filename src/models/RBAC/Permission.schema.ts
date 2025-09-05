import { Schema } from 'mongoose';
import { actions, subjects } from '../../services/CASL/authCaslData';
import { formatString } from '@/utils/helpers/validations.helper';

// Define types
export interface IPermission {
  subject: string;
  actions: string[];
  conditions?: Record<string, any> | null;
  fields?: string[];
}

// Pre-process valid actions and subjects
const validActions = Object.values(actions).map(a => formatString(a, 3));
const validSubject = Object.values(subjects).map(s => 
  s === subjects.ALL ? formatString(s, 3) : formatString(s, 4)
);

const permissionSchema = new Schema<IPermission>({
  subject: { 
    type: String, 
    required: true,
    enum: validSubject,
    validate: {
      validator: function(v: string) {
        return validSubject.includes(v);
      },
      message: `Subject must be one of: ${validSubject.join(', ')}`
    }
  },
  actions: { 
    type: [String], 
    required: true,
    enum: validActions,
    validate: {
      validator: function(v: string[]) {
        return Array.isArray(v) && 
               v.length > 0 && 
               v.every(action => validActions.includes(action));
      },
      message: 'At least one valid action is required.'
    }
  },
  conditions: { 
    type: Schema.Types.Mixed,
    default: null,
    validate: {
      validator: function(v: any) {
        return v === null || 
              (typeof v === 'object' && !Array.isArray(v));
      },
      message: 'Conditions must be an object or null'
    }
  },
  fields: { 
    type: [String],
    default: undefined,
    validate: {
      validator: function(v?: string[]) {
        return v === undefined || 
              (Array.isArray(v) && v.every(f => typeof f === 'string'));
      },
      message: 'Fields must be an array of strings or undefined'
    }
  }
}, { 
  _id: false,
  minimize: false //Ensure empty objects are stored
});

export default permissionSchema;
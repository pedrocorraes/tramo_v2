export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'architect' | 'designer' | 'collaborator';
  avatar?: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  cpf?: string;
  cnpj?: string;
  createdAt: Date;
}

export interface Project {
  id: string;
  name: string;
  client: Client;
  type: 'architecture' | 'interior' | 'commercial';
  status: 'briefing' | 'concept' | 'development' | 'execution' | 'finished';
  startDate: Date;
  endDate?: Date;
  budget: number;
  team: User[];
  briefing?: BriefingForm;
}

export interface BriefingForm {
  id: string;
  name: string;
  type: 'architecture' | 'interior' | 'commercial' | 'custom';
  fields: BriefingField[];
  createdAt: Date;
}

export interface BriefingField {
  id: string;
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number' | 'date';
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[];
  value?: any;
}
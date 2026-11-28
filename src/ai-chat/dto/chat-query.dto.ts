import { IsNotEmpty, IsOptional, IsString, MaxLength, IsArray } from 'class-validator';

export interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export class ChatQueryDto {
  @IsNotEmpty({ message: 'Query cannot be empty' })
  @IsString({ message: 'Query must be a string' })
  @MaxLength(500, { message: 'Query exceeds maximum length of 500 characters' })
  query!: string;

  @IsOptional()
  @IsArray()
  history?: ChatHistoryMessage[];
}

export interface ChatResponseDto {
  success: boolean;
  answer: string;
  sqlQuery?: string;
  dataPointsCount?: number;
  metadata?: {
    tablesConsulted: string[];
    responseTimeMs: number;
    provider: 'gemini' | 'groq' | 'rule-engine';
  };
}

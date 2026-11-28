import { Module } from '@nestjs/common';
import { AiChatController } from './ai-chat.controller.js';
import { AiChatService } from './ai-chat.service.js';
import { AiSecurityGuardService } from './ai-security.service.js';
import { AiLlmProviderService } from './ai-llm-provider.service.js';

@Module({
  controllers: [AiChatController],
  providers: [AiChatService, AiSecurityGuardService, AiLlmProviderService],
  exports: [AiChatService],
})
export class AiChatModule {}

import { Controller, Post, Body, UseGuards, Request, Res } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AiChatService } from './ai-chat.service.js';
import { ChatQueryDto, ChatResponseDto } from './dto/chat-query.dto.js';

@Controller('ai-chat')
@UseGuards(JwtAuthGuard)
export class AiChatController {
  constructor(private readonly aiChatService: AiChatService) {}

  @Post('query')
  async handleQuery(@Body() dto: ChatQueryDto, @Request() req: any): Promise<ChatResponseDto> {
    return this.aiChatService.processQuery(dto.query, req.user, dto.history);
  }

  @Post('stream')
  async handleStreamQuery(
    @Body() dto: ChatQueryDto,
    @Request() req: any,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    try {
      await this.aiChatService.processQueryStream(
        dto.query,
        req.user,
        (chunk: string) => {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          if (typeof (res as any).flush === 'function') {
            (res as any).flush();
          }
        },
        (metadata: any) => {
          res.write(`data: ${JSON.stringify({ done: true, metadata })}\n\n`);
        },
        dto.history,
      );
    } catch (err: any) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'Stream error occurred' })}\n\n`);
    } finally {
      res.end();
    }
  }
}

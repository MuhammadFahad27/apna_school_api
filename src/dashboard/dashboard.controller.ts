import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { UserRole } from '../users/user.entity.js';
import { DashboardService } from './dashboard.service.js';
import { QueryDashboardDto } from './dto/query-dashboard.dto.js';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  getOverview(@Query() query: QueryDashboardDto, @Request() req: any) {
    const user = req.user;
    const schoolId =
      user?.role === UserRole.SUPER_ADMIN
        ? (query as any)?.school_id || undefined
        : user?.schoolId || user?.school_id;

    return this.dashboardService.getDashboardOverview(query, schoolId);
  }
}

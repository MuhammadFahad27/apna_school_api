import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { StaffService } from './staff.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { QueryStaffDto } from './dto/query-staff.dto.js';
import { UserRole } from '../users/user.entity.js';

@Controller('staff')
@UseGuards(JwtAuthGuard)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post()
  create(@Body() dto: CreateStaffDto, @Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? (dto as any).school_id
        : req.user?.schoolId || req.user?.school_id;
    return this.staffService.createStaff(dto, schoolId);
  }

  @Get('stats')
  getStats(@Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? undefined
        : req.user?.schoolId || req.user?.school_id;
    return this.staffService.getStats(schoolId);
  }

  @Get()
  findAll(@Query() query: QueryStaffDto, @Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? undefined
        : req.user?.schoolId || req.user?.school_id;
    return this.staffService.findAllStaff(query, schoolId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.staffService.findOneStaff(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.updateStaff(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.staffService.removeStaff(id);
  }
}

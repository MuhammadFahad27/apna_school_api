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
import { TeachersService } from './teachers.service.js';
import { CreateTeacherDto } from './dto/create-teacher.dto.js';
import { UpdateTeacherDto } from './dto/update-teacher.dto.js';
import { QueryTeachersDto } from './dto/query-teachers.dto.js';
import { EmploymentStatus } from './entities/teacher.entity.js';
import { UserRole } from '../users/user.entity.js';

@Controller('teachers')
@UseGuards(JwtAuthGuard)
export class TeachersController {
  constructor(private readonly teachersService: TeachersService) {}

  @Post()
  create(@Body() dto: CreateTeacherDto, @Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? (dto as any).school_id
        : req.user?.schoolId || req.user?.school_id;
    return this.teachersService.createTeacher(dto, schoolId);
  }

  @Get('stats')
  getStats(@Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? undefined
        : req.user?.schoolId || req.user?.school_id;
    return this.teachersService.getStats(schoolId);
  }

  @Get()
  findAll(@Query() query: QueryTeachersDto, @Request() req: any) {
    const schoolId =
      req.user?.role === UserRole.SUPER_ADMIN
        ? undefined
        : req.user?.schoolId || req.user?.school_id;
    return this.teachersService.findAllTeachers(query, schoolId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.teachersService.findOneTeacher(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherDto,
  ) {
    return this.teachersService.updateTeacher(id, dto);
  }

  @Patch(':id/status')
  toggleStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: EmploymentStatus,
  ) {
    return this.teachersService.toggleTeacherStatus(id, status);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permanent') permanent?: string,
  ) {
    return this.teachersService.removeTeacher(id, permanent === 'true');
  }
}

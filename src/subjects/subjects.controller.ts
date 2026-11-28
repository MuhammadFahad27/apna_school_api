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
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SubjectsService } from './subjects.service.js';
import { CreateSubjectDto } from './dto/create-subject.dto.js';
import { UpdateSubjectDto } from './dto/update-subject.dto.js';
import { QuerySubjectsDto } from './dto/query-subjects.dto.js';
import { SubjectStatus } from './entities/subject.entity.js';
import { UserRole } from '../users/user.entity.js';

@Controller('subjects')
@UseGuards(JwtAuthGuard)
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  private getSchoolId(req: any): string | undefined {
    return req.user?.role === UserRole.SUPER_ADMIN
      ? undefined
      : req.user?.schoolId || req.user?.school_id;
  }

  @Post()
  create(@Body() dto: CreateSubjectDto, @Req() req: any) {
    const schoolId = this.getSchoolId(req);
    return this.subjectsService.create(dto, schoolId);
  }

  @Get('stats')
  getStats(@Req() req: any) {
    const schoolId = this.getSchoolId(req);
    return this.subjectsService.getStats(schoolId);
  }

  @Get()
  findAll(@Query() query: QuerySubjectsDto, @Req() req: any) {
    const schoolId = this.getSchoolId(req);
    return this.subjectsService.findAll(query, schoolId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.subjectsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubjectDto,
  ) {
    return this.subjectsService.update(id, dto);
  }

  @Patch(':id/status')
  toggleStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status?: SubjectStatus,
  ) {
    return this.subjectsService.toggleStatus(id, status);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permanent') permanent?: string,
  ) {
    return this.subjectsService.remove(id, permanent === 'true');
  }
}

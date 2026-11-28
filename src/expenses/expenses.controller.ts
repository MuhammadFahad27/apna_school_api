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
import { ExpensesService } from './expenses.service.js';
import { CreateExpenseCategoryDto } from './dto/create-expense-category.dto.js';
import { UpdateExpenseCategoryDto } from './dto/update-expense-category.dto.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { UpdateExpenseDto } from './dto/update-expense.dto.js';
import { QueryExpensesDto } from './dto/query-expenses.dto.js';
import { UserRole } from '../users/user.entity.js';

@Controller('expenses')
@UseGuards(JwtAuthGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  private getSchoolId(req: any): string | undefined {
    return req.user?.role === UserRole.SUPER_ADMIN
      ? undefined
      : req.user?.schoolId || req.user?.school_id;
  }

  // ---------------- CATEGORIES ----------------
  @Get('categories')
  getCategories(
    @Query('includeInactive') includeInactive?: string,
    @Req() req?: any,
  ) {
    const schoolId = this.getSchoolId(req);
    return this.expensesService.getCategories(includeInactive !== 'false', schoolId);
  }

  @Post('categories')
  createCategory(@Body() dto: CreateExpenseCategoryDto, @Req() req: any) {
    const schoolId = this.getSchoolId(req);
    return this.expensesService.createCategory(dto, schoolId);
  }

  @Patch('categories/:id')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseCategoryDto,
  ) {
    return this.expensesService.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.deleteCategory(id);
  }

  // ---------------- STATS & FINANCIAL SUMMARY ----------------
  @Get('stats')
  getStats(
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Req() req?: any,
  ) {
    const schoolId = this.getSchoolId(req);
    return this.expensesService.getStats(
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
      schoolId,
    );
  }

  @Get('financial-summary')
  getFinancialSummary(@Query('year') year?: string, @Req() req?: any) {
    const schoolId = this.getSchoolId(req);
    return this.expensesService.getFinancialSummary(
      year ? Number(year) : undefined,
      schoolId,
    );
  }

  // ---------------- EXPENSES CRUD ----------------
  @Get()
  findAll(@Query() query: QueryExpensesDto, @Req() req: any) {
    const schoolId = this.getSchoolId(req);
    return this.expensesService.findAllExpenses(query, schoolId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.findOneExpense(id);
  }

  @Post()
  create(@Body() dto: CreateExpenseDto, @Req() req: any) {
    const userId = req.user?.sub || req.user?.id;
    const schoolId = this.getSchoolId(req);
    return this.expensesService.createExpense(dto, userId, schoolId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expensesService.updateExpense(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.expensesService.deleteExpense(id);
  }
}

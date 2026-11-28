import { relations } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import type { QuestionItem } from '../types/exam.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('teacher'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questionBank = pgTable('question_bank', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  subject: text('subject').notNull(),
  questions: jsonb('questions').$type<QuestionItem[]>().notNull().default([]),
  createdByUid: text('created_by_uid').references(() => users.uid, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const exams = pgTable('exams', {
  id: text('id').primaryKey(),
  subject: text('subject').notNull(),
  grade: text('grade').notNull(),
  title: text('title').notNull(),
  code: text('code').notNull().unique(),
  duration: integer('duration').notNull().default(45),
  token: text('token').notNull(),
  password: text('password').notNull(),
  documentName: text('document_name').notNull().default(''),
  questionBankId: text('question_bank_id').references(() => questionBank.id, { onDelete: 'set null' }),
  questions: jsonb('questions').$type<QuestionItem[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdByUid: text('created_by_uid').references(() => users.uid, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const examResults = pgTable('exam_results', {
  id: text('id').primaryKey(),
  examId: text('exam_id').references(() => exams.id, { onDelete: 'cascade' }),
  studentName: text('student_name').notNull(),
  grade: text('grade').notNull(),
  subject: text('subject').notNull(),
  examTitle: text('exam_title').notNull(),
  finishedAt: text('finished_at').notNull(),
  score: integer('score').notNull().default(0),
  answeredCount: integer('answered_count').notNull().default(0),
  totalQuestions: integer('total_questions').notNull().default(0),
  answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
  status: text('status').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tabViolations = pgTable('tab_violations', {
  id: text('id').primaryKey(),
  examId: text('exam_id').references(() => exams.id, { onDelete: 'cascade' }),
  resultId: text('result_id').references(() => examResults.id, { onDelete: 'cascade' }),
  studentName: text('student_name').notNull(),
  grade: text('grade').notNull(),
  subject: text('subject').notNull(),
  examTitle: text('exam_title').notNull(),
  count: integer('count').notNull().default(1),
  scoreSnapshot: integer('score_snapshot').notNull().default(0),
  answeredSnapshot: text('answered_snapshot').notNull().default('0/0'),
  statusText: text('status_text').notNull(),
  timeLabel: text('time_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  questionBanks: many(questionBank),
  exams: many(exams),
}));

export const questionBankRelations = relations(questionBank, ({ one, many }) => ({
  author: one(users, {
    fields: [questionBank.createdByUid],
    references: [users.uid],
  }),
  exams: many(exams),
}));

export const examsRelations = relations(exams, ({ one, many }) => ({
  author: one(users, {
    fields: [exams.createdByUid],
    references: [users.uid],
  }),
  bank: one(questionBank, {
    fields: [exams.questionBankId],
    references: [questionBank.id],
  }),
  results: many(examResults),
  violations: many(tabViolations),
}));

export const examResultsRelations = relations(examResults, ({ one, many }) => ({
  exam: one(exams, {
    fields: [examResults.examId],
    references: [exams.id],
  }),
  violations: many(tabViolations),
}));

export const tabViolationsRelations = relations(tabViolations, ({ one }) => ({
  exam: one(exams, {
    fields: [tabViolations.examId],
    references: [exams.id],
  }),
  result: one(examResults, {
    fields: [tabViolations.resultId],
    references: [examResults.id],
  }),
}));

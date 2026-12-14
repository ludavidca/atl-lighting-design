import { RuleTester, type Rule } from 'eslint'
import * as vueParser from 'vue-eslint-parser'
import { describe, it } from 'vitest'
import noTextInExpressions from './no-text-in-expressions.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const tester = new RuleTester({
  languageOptions: { parser: vueParser, ecmaVersion: 2024, sourceType: 'module' },
})

const template = (markup: string) => `<template>\n  ${markup}\n</template>\n`

tester.run('no-text-in-expressions', noTextInExpressions as Rule.RuleModule, {
  valid: [
    '<p>{{ }}</p>',
    "<p>{{ ' — ' }}</p>",
    "<p>{{ state === 'saved' }}</p>",
    '<p v-bind="attributes" />',
    `<p :[name]="'Hello'" />`,
  ].map(template),
  invalid: (
    [
      [`<p :title="ok ? 'Yes' : 'No'" />`, 2],
      [`<p v-text="name || 'Guest'" />`, 1],
      ["<p>{{ 'Hello, ' + name }}</p>", 1],
      ["<p>{{ `Hello ${ok ? 'friend' : ''}` }}</p>", 2],
    ] as [string, number][]
  ).map(([markup, count]) => ({
    code: template(markup),
    errors: Array.from({ length: count }, () => ({ messageId: 'text' })),
  })),
})

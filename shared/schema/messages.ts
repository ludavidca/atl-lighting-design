import type { z } from 'zod'
import type { Text } from './content.ts'

export const MESSAGES = {
  required: { en: 'Required', cn: '必填' },
  slug: {
    en: 'Use lower-case letters and numbers, joined by single hyphens',
    cn: '只能使用小写字母和数字，以单个连字符连接',
  },
  'photo-id': { en: 'Not a valid photo id', cn: '照片编号无效' },
  'crop-outside': { en: 'The crop goes outside the photo', cn: '裁剪范围超出照片' },
  'order-key': { en: 'Use a year or "none"', cn: '请使用年份或 "none"' },
  'unknown-field': { en: 'Unknown field', cn: '未知字段' },
  'bad-character': {
    en: 'Contains a hidden control character, a line break or a damaged character (�)',
    cn: '含有隐藏的控制字符、换行或损坏的字符（�）',
  },
  'html-entity': {
    en: 'Contains HTML code (like &mdash;): type the character itself',
    cn: '含有 HTML 代码（如 &mdash;），请直接输入字符',
  },
  'text-field': { en: 'Not a text field', cn: '不是文本字段' },
  'too-many': { en: 'Too many entries', cn: '条目过多' },
  'too-deep': { en: 'This file is nested too deeply', cn: '文件嵌套层级过深' },
  'too-large': { en: 'This file is too large', cn: '文件过大' },
  'too-many-files': { en: 'Too many files, or too much content', cn: '文件过多或内容过大' },
  'too-many-errors': {
    en: 'Too many problems; only the first are listed',
    cn: '问题过多，仅列出前面部分',
  },
  'invalid-json': { en: 'This file is not valid JSON', cn: '文件不是有效的 JSON' },
  'unknown-file': { en: 'This file does not belong here', cn: '此文件不应放在这里' },
  'missing-file': { en: 'This file is missing', cn: '缺少此文件' },
  'slug-file': { en: 'The slug must match the file name', cn: '标识必须与文件名一致' },
  duplicate: { en: 'Already used by another entry', cn: '已被其他条目使用' },
  'duplicate-title': {
    en: 'Another entry has the same title. Change one of them',
    cn: '已有其他条目使用相同标题，请修改其中一个',
  },
  'old-address': {
    en: 'The old site used this web address, so it already leads elsewhere. Choose another',
    cn: '旧网站使用过此网址，现已跳转到其他页面，请换一个',
  },
  'unknown-category': { en: 'No such category', cn: '没有这个分类' },
  'unknown-body': { en: 'No such award body', cn: '没有这个颁奖机构' },
  'unknown-project': { en: 'No such project', cn: '没有这个项目' },
  'hidden-project': { en: 'This project is hidden', cn: '此项目已隐藏' },
  'unknown-photo': { en: 'This photo has not been uploaded', cn: '此照片尚未上传' },
  'photo-type': {
    en: 'Only JPEG, PNG, WebP or TIFF photos can be uploaded',
    cn: '只能上传 JPEG、PNG、WebP 或 TIFF 格式的照片',
  },
  'photo-heic': {
    en: 'HEIC photos are not accepted. Export the photo as JPEG first, or on iPhone set Camera › Formats to Most Compatible',
    cn: '不支持 HEIC 照片。请先导出为 JPEG，或在 iPhone 的“设置 › 相机 › 格式”中选择“兼容性最佳”',
  },
  'photo-too-large': { en: 'Photos can be at most 30 MB', cn: '照片不能超过 30 MB' },
  'photo-pixels': {
    en: 'This photo has more than 100 megapixels. Make it smaller and upload it again',
    cn: '照片超过 1 亿像素，请缩小后重新上传',
  },
  'photo-damaged': {
    en: 'This photo file is damaged or incomplete. Upload it again',
    cn: '照片文件已损坏或不完整，请重新上传',
  },
  'photo-edit': { en: 'This crop or rotation does not fit the photo', cn: '裁剪或旋转与照片不符' },
  'editors-only': { en: 'Only editors can do this', cn: '只有编辑者可以执行此操作' },
  'changed-elsewhere': {
    en: 'Someone else changed this since you started. Your draft is kept',
    cn: '在您编辑期间已有他人修改此内容，您的草稿已保留',
  },
  'publish-failed': {
    en: 'Could not reach GitHub, so nothing was published. Try again',
    cn: '无法连接 GitHub，未发布任何内容，请重试',
  },
  'too-many-requests': {
    en: 'Too many requests. Wait a minute and try again',
    cn: '请求过多，请稍候一分钟再试',
  },
  'invalid-request': { en: 'This request is not valid', cn: '请求无效' },
  'missing-order': { en: 'Not in the project order', cn: '未列入项目排序' },
  'wrong-year': {
    en: "Listed under a year other than the project's",
    cn: '所在年份与项目年份不符',
  },
  'listed-twice': { en: 'Listed more than once', cn: '重复列出' },
  'no-year': { en: 'No year yet', cn: '尚未填写年份' },
  'no-description': { en: 'No description yet', cn: '尚未填写简介' },
} satisfies Record<string, Text>

export type MessageKey = keyof typeof MESSAGES

const isKey = (message: string): message is MessageKey => Object.hasOwn(MESSAGES, message)

const invalid = { en: 'Not a valid value', cn: '无效的值' }

const TYPES: Record<string, Text> = {
  string: { en: 'text', cn: '文字' },
  number: { en: 'a number', cn: '数字' },
  int: { en: 'a whole number', cn: '整数' },
  boolean: { en: 'true or false', cn: '是或否' },
  array: { en: 'a list', cn: '列表' },
  object: { en: 'an object', cn: '对象' },
}

export function issueMessage(issue: z.core.$ZodIssue): Text {
  if (isKey(issue.message)) return MESSAGES[issue.message]
  switch (issue.code) {
    case 'invalid_type': {
      if (issue.input === undefined) return MESSAGES.required
      const name = TYPES[issue.expected]
      return name ? { en: `Expected ${name.en}`, cn: `应为${name.cn}` } : invalid
    }
    case 'too_small': {
      const minimum = String(issue.minimum)
      if (issue.origin === 'array') {
        return { en: `Add at least ${minimum}`, cn: `至少需要 ${minimum} 项` }
      }
      return { en: `Must be at least ${minimum}`, cn: `不能小于 ${minimum}` }
    }
    case 'too_big': {
      const maximum = String(issue.maximum)
      if (issue.origin === 'string') {
        return { en: `At most ${maximum} characters`, cn: `最多 ${maximum} 个字符` }
      }
      if (issue.origin === 'array') {
        return { en: `At most ${maximum} entries`, cn: `最多 ${maximum} 项` }
      }
      return { en: `Must be at most ${maximum}`, cn: `不能大于 ${maximum}` }
    }
    case 'invalid_format':
      return { en: `Not a valid ${issue.format}`, cn: `格式无效（${issue.format}）` }
    case 'invalid_value':
      return {
        en: `Choose one of: ${issue.values.join(', ')}`,
        cn: `请选择：${issue.values.join('、')}`,
      }
    case 'invalid_union':
      return { en: 'Not one of the allowed kinds', cn: '不是允许的类型' }
    case 'invalid_key':
      return MESSAGES['order-key']
    case 'unrecognized_keys':
      return MESSAGES['unknown-field']
    default:
      return invalid
  }
}

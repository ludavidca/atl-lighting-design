const VISIBLE_ATTRIBUTES = new Set([
  'alt',
  'aria-description',
  'aria-label',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
  'label',
  'placeholder',
  'title',
])

const WORD = /\p{L}/u

function shownText(node) {
  if (!node) return []
  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' && WORD.test(node.value) ? [node] : []
    case 'TemplateLiteral':
      return [
        ...(node.quasis.some((part) => WORD.test(part.value.raw)) ? [node] : []),
        ...node.expressions.flatMap(shownText),
      ]
    case 'ConditionalExpression':
      return [...shownText(node.consequent), ...shownText(node.alternate)]
    case 'LogicalExpression':
      return [...shownText(node.left), ...shownText(node.right)]
    case 'BinaryExpression':
      return node.operator === '+' ? [...shownText(node.left), ...shownText(node.right)] : []
    default:
      return []
  }
}

function isShown(container) {
  const { parent } = container
  if (parent.type === 'VElement') return true
  if (parent.type !== 'VAttribute' || !parent.directive) return false
  const { name, argument } = parent.key
  if (name.name === 'text') return true
  return name.name === 'bind' && VISIBLE_ATTRIBUTES.has(argument?.name)
}

export default {
  meta: {
    type: 'problem',
    messages: { text: 'Visible text belongs in i18n/locales.' },
    schema: [],
  },
  create(context) {
    return context.sourceCode.parserServices.defineTemplateBodyVisitor({
      VExpressionContainer(container) {
        if (!isShown(container)) return
        for (const node of shownText(container.expression)) {
          context.report({ node, messageId: 'text' })
        }
      },
    })
  },
}

import type { Text } from '../../../shared/schema/content'

export interface HelpTopic {
  title: Text
  steps: Text[]
}

export const HELP_FIRST: Text = {
  cn: '用编辑器之前，先打开 VPN，做完再关。',
  en: 'Turn your VPN on before using the editor, and leave it on until you finish.',
}

export const HELP: HelpTopic[] = [
  {
    title: { cn: '网页打不开，或者一直转圈', en: 'The page will not open, or keeps loading' },
    steps: [
      {
        cn: '看 VPN 是否开着，显示已连接。',
        en: 'Check that the VPN is on and says it is connected.',
      },
      {
        cn: '在 VPN 里换一个线路（节点），再刷新网页。',
        en: 'Choose a different server in the VPN, then reload the page.',
      },
      { cn: '关掉浏览器，重新打开。', en: 'Close the browser and open it again.' },
    ],
  },
  {
    title: { cn: '收不到登录邮件', en: 'The sign-in email does not arrive' },
    steps: [
      { cn: '等几分钟，再看看“垃圾邮件”。', en: 'Wait a few minutes, then look in spam.' },
      {
        cn: '检查邮箱地址有没有打错，再发一次。',
        en: 'Check the address for typos and send it again.',
      },
    ],
  },
  {
    title: { cn: '登录链接打不开或过期了', en: 'The sign-in link fails or has expired' },
    steps: [
      {
        cn: '请在电脑上点开邮件里的链接，不要用手机。',
        en: 'Open the link on the computer, not on a phone.',
      },
      {
        cn: '链接只能用一次。回到登录页，重新发一封。',
        en: 'A link works once. Go back and send a new one.',
      },
    ],
  },
  {
    title: { cn: '顶上出现“网络断了”', en: '“No connection” appears at the top' },
    steps: [
      {
        cn: '重新打开 VPN。连上以后，提示会自己消失。',
        en: 'Turn the VPN back on. The notice goes away by itself once connected.',
      },
      { cn: '写好的内容还在这台电脑上，不会丢。', en: 'What you wrote is still on this computer.' },
    ],
  },
  {
    title: { cn: '照片传不上去', en: 'A photo will not upload' },
    steps: [
      { cn: '按照片上的“重试”。', en: 'Press Retry on the photo.' },
      {
        cn: '只能传 JPG、PNG、WebP、TIFF，每张不超过 30 MB。苹果手机的 HEIC 照片要先转成 JPG。',
        en: 'JPG, PNG, WebP or TIFF, up to 30 MB each. Turn iPhone HEIC photos into JPG first.',
      },
    ],
  },
  {
    title: {
      cn: '不能发布，或者发布后网站没变',
      en: 'Publish is blocked, or the site has not changed',
    },
    steps: [
      {
        cn: '发布页会列出还缺什么，按“去填”补上。',
        en: 'The Publish page lists what is missing. Press Fix.',
      },
      { cn: '中文和英文都要填，才能发布。', en: 'Both Chinese and English are needed to publish.' },
      { cn: '改完就发布，不要攒太多。', en: 'Publish often.' },
      {
        cn: '发布要等几分钟，然后刷新网站。',
        en: 'Publishing takes a few minutes. Then reload the website.',
      },
      {
        cn: '如果写着发布没有成功：网站还是原来的样子，改动没丢。再发布一次，还不行就告诉 David。',
        en: 'If it failed, the site is unchanged and your edits are kept. Publish again; if it still fails, tell David.',
      },
    ],
  },
  {
    title: { cn: '改错了', en: 'I changed something by mistake' },
    steps: [
      { cn: '还没发布的：直接改回来。', en: 'Not published yet: change it back.' },
      {
        cn: '已经发布了：告诉 David，网站可以恢复到之前的样子。',
        en: 'Already published: tell David, who can put the site back as it was.',
      },
    ],
  },
  {
    title: { cn: '之前改的东西不见了', en: 'My earlier edits are gone' },
    steps: [
      {
        cn: '没发布的修改只存在原来那台电脑的浏览器里。请用同一台电脑、同一个浏览器。',
        en: 'Unpublished edits live only in the browser where you made them. Use the same computer and browser.',
      },
      { cn: '不要清除浏览器数据。', en: 'Do not clear the browser’s data.' },
    ],
  },
  {
    title: { cn: '还是不行', en: 'Still stuck' },
    steps: [
      {
        cn: '截一张图发给 David（苹果电脑：Command + Shift + 4；Windows：Win + Shift + S）。',
        en: 'Send David a screenshot (Mac: Command + Shift + 4, Windows: Win + Shift + S).',
      },
    ],
  },
]

type Project = {
  name: string
  description: string
  link: string
  video: string
  id: string
}

type WorkExperience = {
  company: string
  title: string
  start: string
  end: string
  link: string
  id: string
}

type BlogPost = {
  title: string
  description: string
  link: string
  uid: string
}

type SocialLink = {
  label: string
  link: string
}

export const PROJECTS: Project[] = [
  {
    name: 'Financial Zen',
    description:
      'Financial Zen is a app that helps genz to manage and learn about finances.',
    link: 'https://financialzen.id',
    video:
      'https://stream.mux.com/bjyGMebh5nH6r7sJUPvn01Zc9jnoe29HpwmzjcyfeoKM.m3u8',
    id: 'project1',
  },
]

export const WORK_EXPERIENCE: WorkExperience[] = [
  {
    company: 'Kredivo Group',
    title: 'Software Engineer',
    start: '2021',
    end: 'Present',
    link: 'https://www.linkedin.com/company/kredivo-group',
    id: 'work1',
  },
]

export const BLOG_POSTS: BlogPost[] = [
  {
    title:
      'Salak II (2.180 MDPL): Pertama Kali Naik Gunung, Langsung Disuguhi Kabut Tebal dan Kaki Gemetar',
    description:
      'Kanopi rapat, akar basah, dan alasan kenapa kabut sering kali lebih berkesan dari puncak.',
    link: '/blog/salak-ii-2180-mdpl',
    uid: 'blog-4',
  },
  {
    title: 'Copilot Cloud Agent Cost Breakdown',
    description:
      'Analyzing the cost structure of Copilot Cloud Agent and its implications for cloud budgeting.',
    link: '/blog/copilot-cloud-agent-cost-breakdown',
    uid: 'blog-3',
  },
  {
    title:
      'Perilaku Keuangan Generasi Z terhadap Kredit & BNPL: Riset, Impulsivitas, dan Dampaknya',
    description:
      'Sharing hasil riset tentang perilaku keuangan Generasi Z terhadap kredit dan BNPL, serta dampaknya terhadap keputusan finansial mereka.',
    link: '/blog/perilaku-keuangan-generasi-z-terhadap-kredit-dan-bnpl',
    uid: 'blog-2',
  },
  {
    title: 'Cara Jitu Nulis Appraisal Review: Dari Cupu ke Level 2',
    description:
      'Sharing gimana cara nulis appraisal review untuk jadi engineer yang lebih mateng',
    link: '/blog/cara-nulis-appraisal-review-dari-cupu-ke-level-2',
    uid: 'blog-1',
  },
]

export const SOCIAL_LINKS: SocialLink[] = [
  {
    label: 'Github',
    link: 'https://github.com/dvrg',
  },
  {
    label: 'LinkedIn',
    link: 'https://id.linkedin.com/in/dvrg',
  },
  {
    label: 'Instagram',
    link: 'https://www.instagram.com/david.de.rigan',
  },
  {
    label: 'CV',
    link: '/cv/latest',
  },
]

export const EMAIL = 'hi@davidrigan.com'

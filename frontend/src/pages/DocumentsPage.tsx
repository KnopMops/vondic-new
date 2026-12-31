import { useEffect, useState } from 'react';
import { ArrowLeft, Cookie, FileCheck2, FileText, Scale, Shield, Sun, Moon } from 'lucide-react';

export interface LegalDoc {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  updatedAt: string;
  icon: typeof Shield;
  sections: { heading: string; paragraphs: string[] }[];
}

const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: 'privacy-policy',
    title: 'Политика конфиденциальности и обработки персональных данных',
    shortTitle: 'Политика конфиденциальности',
    description: 'Какие данные собирает Vondic, как они защищаются (E2EE, VProto AEAD, Argon2id) и как удалить аккаунт (152-ФЗ).',
    updatedAt: '2026 г.',
    icon: Shield,
    sections: [
      {
        heading: '1. Общие положения',
        paragraphs: [
          'Настоящая Политика разработана в соответствии с Федеральным законом РФ от 27.07.2006 № 152-ФЗ «О персональных данных» и определяет порядок обработки и защиты персональных данных пользователей сервиса Vondic (https://vondic.ru).',
          'Оператор персональных данных: Чмиль Андрей Дмитриевич (физическое лицо, правообладатель сервиса Vondic; контакт для обращений: support@vondic.ru). Сервис в настоящий момент предоставляется бесплатно и не собирает платёжные реквизиты.',
        ],
      },
      {
        heading: '2. Какие данные мы обрабатываем',
        paragraphs: [
          '• Регистрационные и профильные данные: email, имя пользователя (@username), отображаемое имя, описание профиля, аватар, статус.',
          '• Данные безопасности: хэш пароля (Argon2id — пароль в открытом виде не хранится), настройки 2FA (email, TOTP, Passkeys), метаданные сессий (IP, устройство, User-Agent).',
          '• Коммуникационные данные: сообщения в облачных чатах, группах и каналах, загружаемые медиафайлы, реакции, опросы, контакты и чёрный список.',
          '• Секретные чаты (E2EE): ключи шифрования ECDH P-256 + AES-256-GCM хранятся только на устройствах участников — Оператор технически не имеет доступа к содержимому таких сообщений.',
        ],
      },
      {
        heading: '3. Цели обработки и защита данных',
        paragraphs: [
          'Данные обрабатываются исключительно для работы мессенджера, синхронизации, защиты аккаунта (2FA, антиспам), отправки сервисных уведомлений и поддержки пользователей.',
          'Персональные данные граждан РФ хранятся на серверах на территории Российской Федерации. Мы не продаём и не передаём данные третьим лицам в рекламных целях.',
        ],
      },
      {
        heading: '4. Права пользователя и удаление аккаунта',
        paragraphs: [
          'Вы можете в любой момент экспортировать историю чатов, изменить данные профиля или полностью удалить аккаунт в настройках Vondic (либо написав на support@vondic.ru). При удалении профиль переводится в статус «Удалённый аккаунт», активные сессии аннулируются, а персональные данные удаляются в течение 30 дней.',
        ],
      },
    ],
  },
  {
    slug: 'terms-of-use',
    title: 'Пользовательское соглашение сервиса Vondic',
    shortTitle: 'Пользовательское соглашение',
    description: 'Правила использования мессенджера Vondic, права и обязанности сторон, модерация и разрешение споров.',
    updatedAt: '2026 г.',
    icon: Scale,
    sections: [
      {
        heading: '1. Предмет соглашения',
        paragraphs: [
          'Настоящее Соглашение регулирует отношения между Правообладателем и Администрацией сервиса Vondic (Чмиль Андрей Дмитриевич) и Пользователем веб-версии, PWA и десктопного приложения Vondic.',
          'Сервис предоставляется на безвозмездной основе («как есть»). Регистрируясь в Vondic, Пользователь принимает условия настоящего Соглашения, Политики конфиденциальности и Правил сообщества.',
        ],
      },
      {
        heading: '2. Регистрация и безопасность',
        paragraphs: [
          'Для доступа к Сервису Пользователь указывает актуальный email, устанавливает облачный пароль и подтверждает двухфакторную аутентификацию (2FA).',
          'Пользователь несёт ответственность за сохранность учётных данных. Запрещается массовая автоматическая регистрация для спама и выдача себя за представителей Администрации.',
        ],
      },
      {
        heading: '3. Запрещённые действия и модерация',
        paragraphs: [
          'Запрещается распространять контент, нарушающий законодательство РФ и международные нормы, рассылать спам и фишинг, совершать атаки на инфраструктуру и нарушать авторские права.',
          'При нарушении правил Администрация вправе ограничить доступ или заблокировать аккаунт, бота, группу или канал (с переводом в статус «Удалённый аккаунт»).',
        ],
      },
      {
        heading: '4. Разрешение споров',
        paragraphs: [
          'Все обращения направляются на support@vondic.ru и рассматриваются в течение 15 рабочих дней. Применимое право — законодательство Российской Федерации.',
        ],
      },
    ],
  },
  {
    slug: 'personal-data-consent',
    title: 'Согласие на обработку персональных данных',
    shortTitle: 'Согласие на обработку ПДн',
    description: 'Условия согласия пользователя на обработку персональных данных в соответствии со ст. 9 152-ФЗ.',
    updatedAt: '2026 г.',
    icon: FileCheck2,
    sections: [
      {
        heading: '1. Объект согласия',
        paragraphs: [
          'Регистрируясь в Vondic, Пользователь свободно, своей волей и в своём интересе даёт Оператору персональных данных (Чмиль Андрей Дмитриевич) согласие на обработку: адреса электронной почты, имени/@username, аватара, технических данных устройства и сессии, а также данных, добровольно загружаемых в чаты и каналы.',
        ],
      },
      {
        heading: '2. Действия с данными и цели',
        paragraphs: [
          'Сбор, запись, систематизация, хранение, уточнение, использование, обезличивание, блокирование и уничтожение с использованием средств автоматизации — для аутентификации (включая email 2FA), работы мессенджера и поддержки пользователей.',
        ],
      },
      {
        heading: '3. Срок действия и отзыв',
        paragraphs: [
          'Согласие действует до удаления аккаунта или отзыва. Отозвать согласие можно в любой момент, удалив аккаунт в настройках Vondic или направив письмо на support@vondic.ru с темой «Отзыв согласия на обработку ПДн».',
        ],
      },
    ],
  },
  {
    slug: 'cookie-policy',
    title: 'Политика использования Cookie и локального хранилища',
    shortTitle: 'Политика Cookie',
    description: 'Какие технические cookie, localStorage и IndexedDB использует Vondic (без рекламных трекеров).',
    updatedAt: '2026 г.',
    icon: Cookie,
    sections: [
      {
        heading: '1. Какие технологии мы используем',
        paragraphs: [
          '• Строго необходимые: токены авторизации, защитный токен Site Gate (vondic_media_gate), защита от CSRF и спама.',
          '• Функциональные: тема оформления, настройки экономии трафика, облачные черновики и оффлайн-очередь отправки (IndexedDB Outbox).',
          '• Push-уведомления (PWA): техническая подписка Service Worker, активируемая только с согласия пользователя и автоматически отключаемая при выходе из аккаунта.',
        ],
      },
      {
        heading: '2. Отсутствие рекламных трекеров',
        paragraphs: [
          'Vondic не использует сторонние рекламные cookie и не передаёт историю действий рекламным сетям. Очистить cookie и хранилище можно в любой момент в настройках браузера.',
        ],
      },
    ],
  },
  {
    slug: 'community-guidelines',
    title: 'Правила сообщества, модерации и порядок подачи жалоб',
    shortTitle: 'Правила сообщества и жалобы',
    description: 'Нормы поведения в публичных каналах, группах и ботах, порядок подачи жалоб и DMCA-обращений.',
    updatedAt: '2026 г.',
    icon: FileText,
    sections: [
      {
        heading: '1. Что строго запрещено',
        paragraphs: [
          '• Незаконный контент (экстремизм, насилие, эксплуатация несовершеннолетних, незаконный оборот запрещённых веществ).',
          '• Мошенничество, фишинг, распространение вредоносного ПО, массовый спам и злоупотребление Bot API.',
          '• Публикация чужих персональных данных без согласия (доксинг) и нарушение авторских прав.',
        ],
      },
      {
        heading: '2. Как подать жалобу (включая DMCA)',
        paragraphs: [
          'Напишите в службу поддержки через /support внутри Vondic или на support@vondic.ru, указав ссылку/@username нарушителя и суть обращения. Жалобы рассматриваются в срок от 24 часов до 3 рабочих дней.',
        ],
      },
    ],
  },
];

function resolveInitialSlug(pathname: string): string | null {
  if (pathname === '/privacy') return 'privacy-policy';
  if (pathname === '/terms') return 'terms-of-use';
  if (pathname.startsWith('/documents/')) {
    const slug = pathname.slice('/documents/'.length).replace(/\/+$/, '');
    if (LEGAL_DOCS.some((d) => d.slug === slug)) return slug;
  }
  return null;
}

export function DocumentsPage({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => resolveInitialSlug(pathname));
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  useEffect(() => {
    setSelectedSlug(resolveInitialSlug(pathname));
  }, [pathname]);

  const activeDoc = selectedSlug ? LEGAL_DOCS.find((d) => d.slug === selectedSlug) || null : null;

  function openDoc(slug: string) {
    setSelectedSlug(slug);
    onNavigate(`/documents/${slug}`);
  }

  function toggleTheme() {
    const next: 'light' | 'dark' = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'
      }`}
    >
      <header className={`safe-top border-b ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4 sm:px-5 text-[14px]">
          <button
            type="button"
            onClick={() => (activeDoc ? onNavigate('/documents') : onNavigate('/'))}
            className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
              dark ? 'text-[#2AABEE] hover:text-[#54BFFF]' : 'text-[#0088CC] hover:text-[#006FA8]'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{activeDoc ? 'Все документы' : 'На главную'}</span>
          </button>

          <div className="flex items-center gap-3">
            <span className={`text-xs ${dark ? 'text-[#7F91A4]' : 'text-[#8C8C8C]'}`}>Документы Vondic</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                dark
                  ? 'text-[#8B9EB0] hover:bg-[#232E3C] hover:text-[#F5F7FA]'
                  : 'text-[#6B7685] hover:bg-[#F2F4F7] hover:text-[#222222]'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-5">
        {!activeDoc ? (
          <>
            <div className="mb-8">
              <h1 className="text-2xl font-bold sm:text-3xl">Правовые документы Vondic</h1>
              <p className={`mt-2 text-sm ${dark ? 'text-[#8B9EB0]' : 'text-[#555555]'}`}>
                Актуальные правила, политика обработки персональных данных и условия использования сервиса Vondic.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {LEGAL_DOCS.map((doc) => (
                <button
                  key={doc.slug}
                  type="button"
                  onClick={() => openDoc(doc.slug)}
                  className={`group flex flex-col items-start rounded-2xl border p-5 text-left transition-all ${
                    dark
                      ? 'border-[#232E3C] bg-[#1F2C39]/70 hover:border-[#2AABEE]/60 hover:bg-[#1F2C39]'
                      : 'border-[#EAECEF] bg-[#F8FAFC] hover:border-[#0088CC]/50 hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <div
                    className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${
                      dark ? 'bg-[#2AABEE]/15 text-[#2AABEE]' : 'bg-[#0088CC]/10 text-[#0088CC]'
                    }`}
                  >
                    <doc.icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-[16px] font-semibold group-hover:text-[#0088CC] dark:group-hover:text-[#2AABEE]">
                    {doc.shortTitle}
                  </h2>
                  <p className={`mt-1.5 text-[13px] leading-relaxed ${dark ? 'text-[#8B9EB0]' : 'text-[#555555]'}`}>
                    {doc.description}
                  </p>
                  <span className={`mt-3 text-[12px] ${dark ? 'text-[#6B7E91]' : 'text-[#8C8C8C]'}`}>
                    Обновлено: {doc.updatedAt} →
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <article className="mx-auto max-w-3xl">
            <div className="mb-6 flex flex-wrap gap-2">
              {LEGAL_DOCS.map((doc) => (
                <button
                  key={doc.slug}
                  type="button"
                  onClick={() => openDoc(doc.slug)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    doc.slug === activeDoc.slug
                      ? 'bg-[#0088CC] text-white'
                      : dark
                        ? 'bg-[#1F2C39] text-[#8B9EB0] hover:text-white'
                        : 'bg-[#F1F5F9] text-[#555555] hover:text-[#222222]'
                  }`}
                >
                  {doc.shortTitle}
                </button>
              ))}
            </div>

            <h1 className="text-2xl font-bold sm:text-3xl">{activeDoc.title}</h1>
            <p className={`mt-2 text-xs ${dark ? 'text-[#7F91A4]' : 'text-[#8C8C8C]'}`}>
              Редакция: {activeDoc.updatedAt} · Сервис: https://vondic.ru · Связь: support@vondic.ru
            </p>

            <div className="mt-8 space-y-6">
              {activeDoc.sections.map((sec) => (
                <section
                  key={sec.heading}
                  className={`rounded-2xl border p-5 ${
                    dark ? 'border-[#232E3C] bg-[#1F2C39]/50' : 'border-[#EAECEF] bg-[#F8FAFC]'
                  }`}
                >
                  <h2 className={`text-[16px] font-semibold ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}>
                    {sec.heading}
                  </h2>
                  <div className={`mt-2.5 space-y-2 text-[14px] leading-relaxed ${dark ? 'text-[#C8D4E0]' : 'text-[#334155]'}`}>
                    {sec.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </article>
        )}
      </main>
    </div>
  );
}

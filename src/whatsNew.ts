import { App, Modal, Setting } from 'obsidian';
import { isChinese, t } from './i18n';

/**
 * What changed in the release the user just updated to.
 *
 * The notes live IN the plugin rather than being fetched from GitHub: no
 * network request is needed and it works offline. Only the CURRENT release is
 * listed - the dialog is shown once, right after an update, so notes for older
 * versions would never be read.
 *
 * Update WHATS_NEW_VERSION and WHATS_NEW together when cutting a release; the
 * text mirrors RELEASE_NOTES.md.
 */
export const WHATS_NEW_VERSION = '1.0.95';

/**
 * English and Chinese side by side in one entry, so a translation cannot be
 * forgotten when a line is added.
 */
interface WhatsNewEntry {
    en: string;
    zh: string;
}

const WHATS_NEW: WhatsNewEntry[] = [
    {
        en: 'Settings → Review now includes Per-deck daily limits: set New/day and Reviews/day separately for each deck, or leave a field empty to inherit the global limit. Limits apply to both single-deck and All-decks sessions.',
        zh: '设置 → 复习新增「按牌组每日上限」：可为每个牌组分别设置新卡/天和复习/天，留空则沿用全局上限；单牌组和“全部牌组”复习都会生效。',
    },
    {
        en: 'Review text now uses Obsidian\'s native compact typography and left alignment. Q&A fronts are no longer centred or enlarged, and card spacing is tighter.',
        zh: '复习界面正文改用 Obsidian 原生的紧凑字号、行高和左对齐，问答正面不再居中或放大，卡片间距也更紧凑。',
    },
    {
        en: 'Indentation guides in review now align with Obsidian\'s list grid across plain text and nested lists. Wide ordered markers like 100. no longer create an extra guide line, and bullet lists use Obsidian\'s native bullets.',
        zh: '复习界面中的文字缩进与嵌套列表缩进线统一到 Obsidian 的列表网格上，普通文字和列表的一级、二级线保持对齐；100. 这类宽编号不再多出缩进线，无序列表使用原生圆点。',
    },
    {
        en: 'Fold arrows are gone: click any foldable line — text, ordered number or bullet — to collapse or expand it. A collapsed line is marked by a soft background only, and the state is remembered per card side.',
        zh: '去掉折叠三角：点击可折叠的文字、编号或圆点即可收起/展开；折叠行只显示淡色背景，展开时没有标记，折叠状态会按卡片正反面记住。',
    },
];

export class WhatsNewModal extends Modal {
    constructor(app: App, private readonly version: string) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('fakecard-whats-new');
        contentEl.createEl('h2', { text: `${t('whatsNew.title')} · ${this.version}` });

        const chinese = isChinese();
        const list = contentEl.createEl('ul');
        list.addClass('fakecard-whats-new-list');
        for (const entry of WHATS_NEW) {
            list.createEl('li', { text: chinese ? entry.zh : entry.en });
        }

        new Setting(contentEl)
            .addButton((button) => button
                .setButtonText(t('whatsNew.notes'))
                .onClick(() => {
                    window.open(
                        `https://github.com/godfatherlg/fakecard/releases/tag/${this.version}`,
                        '_blank',
                    );
                }))
            .addButton((button) => button
                .setButtonText(t('whatsNew.close'))
                .setCta()
                .onClick(() => this.close()));
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

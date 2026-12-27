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
export const WHATS_NEW_VERSION = '1.0.116';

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
        en: 'Batch generation now respects marked headings: marked sections only produce Q&A cards (highlights kept as highlights), while highlights under unmarked headings become cloze cards.',
        zh: '批量建卡按标记标题分优先级：带标记标题的段落只做问答卡、高亮原样保留；未标记标题下的高亮才生成 cloze 卡。',
    },
    {
        en: 'Reading cards are generated at regular-card granularity (heading form / cloze form) and then downgraded, instead of turning a whole note into one card. Deck and tags can be chosen in the dialogs.',
        zh: '阅读卡按普通卡粒度先生成「标题形式 / 挖空形式」再降级，不再整篇变一张；新建与预览弹窗都能选牌组和标签。',
    },
    {
        en: 'Two-tier reading destination: the red promote prompt stays at 3 points; at 10 points the footer button turns yellow and offers to pause the card as finished reading (recoverable from Browse).',
        zh: '阅读卡两档归宿：3 分档红色升格按钮常亮；10 分档变黄提示「读熟了，收起来（暂停）」，可在浏览视图恢复。',
    },
    {
        en: 'Reading cards now have full feature parity: deck, tags, audio recording/playback, recall-path and differentiation notes, and child-card creation with prefilled seeds.',
        zh: '阅读卡功能与普通卡齐平：牌组、标签、音频录音与播放、路径点/鉴别点笔记、建子卡自动提示与预填全部补齐。',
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

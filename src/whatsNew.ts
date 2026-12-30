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
export const WHATS_NEW_VERSION = '1.0.118';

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
        en: 'The Defer menu is now "Move back one card" (tap repeatedly, commits after 1.2s of quiet), "Move to the end of today\'s queue", and "Restore deferred cards" (pulls the parked tail back in order).',
        zh: '「延后」菜单精简为三项：「后移一张」（可连点、停 1.2 秒生效）、「移到今天队尾」、「拉回延后卡」（按放入顺序收回）。',
    },
    {
        en: 'Fixed "Open the note this card came from" in long notes: the most distinctive anchor line now wins over repeated short lines like "答案:D", landing on the card\'s own block.',
        zh: '修复长笔记中「打开这张卡片的来源笔记」跳错行的问题：优先匹配最独特的题干行，不再被重复的短「答案:D」抢先命中。',
    },
    {
        en: 'New "Similar cards" button in review and Browse: grey with no matches, clickable above the configurable threshold (default 70%), red at 90%+. Q&A scores question 0.75 / answer 0.25; cloze and mind-map cards compare whole text equally.',
        zh: '复习与浏览预览新增常驻「相似卡片」按钮：无相似置灰、达到阈值（默认 70%）可点、90% 以上变红；问答卡按题目 0.75 / 答案 0.25 计分，cloze 与导图卡全文等权比对。',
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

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
export const WHATS_NEW_VERSION = '1.0.99';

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
        en: 'Mind map and cloze source badges no longer require matching a heading line: they match the card\'s content anywhere in the note, and only Q&A cards keep the heading anchor rule.',
        zh: '思维导图和挖空卡的来源角标不再要求必须命中标题行：会按卡片内容在原文中匹配任意内容块，只有问答卡保留标题锚定规则。',
    },
    {
        en: 'If a mind map\'s root title or a cloze card\'s first line is not found in the note, the badge now locates the source using the next contiguous content line. When that content sits directly under a heading, the badge is placed after the heading line; otherwise it is placed on the content block itself. This covers mind map root titles that differ from the note heading (for example with a prefix) and edited cloze headings.',
        zh: '当导图根标题或挖空卡首行在原文中找不到时，角标会用紧接着的下一行连续内容定位来源：如果该内容上方紧邻标题行，角标就加在标题行末尾；否则加在内容块末尾。导图根标题与原文标题不完全一致（例如原文标题多了前缀）、挖空卡首行标题被改动等情况都能正确显示。',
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

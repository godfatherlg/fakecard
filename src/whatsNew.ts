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
export const WHATS_NEW_VERSION = '1.0.93';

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
        en: 'File right-click new cards now use the same "new from note" naming and temporary Markdown flow as selections. File Q&A drafts only include marked heading sections.',
        zh: '文件右键新建卡片现在和选中文字采用同一套“用这篇笔记新建…”命名和临时 Markdown 流程；文件问答草稿只包含带标记的标题小节。',
    },
    {
        en: 'File-level cloze creation is scoped: highlights in a list produce the top-level list item (with nested children, no heading prefix); highlights outside lists use the lowest heading section with its title. Cards never contain the whole note.',
        zh: '文件级填空按范围切块：高亮在列表里时取一级列表项（含子项，不带标题名）；不在列表里时才取最低层标题小节并带上标题名。卡片不再包含整篇笔记。',
    },
    {
        en: 'Group move prompts no longer duplicate the "c" prefix, and file-created cards calculate emptied/new groups within the current card scope instead of the whole temporary file.',
        zh: '分组移动提示不再重复拼接 c 前缀；文件生成的卡片按当前卡片范围计算空组和新组，不再把同一临时文件里的其他卡片算进来。',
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

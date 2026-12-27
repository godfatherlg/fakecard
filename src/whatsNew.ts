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
export const WHATS_NEW_VERSION = '1.0.115';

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
        en: 'New reading card (mother card): read the full text on FSRS schedule with no answer side or flip. "Not yet" (Hard), "Finished reading" (Good) and "Very familiar" (Easy) feed a reading score; reach 3 points to promote back to a regular card.',
        zh: '新增阅读卡（母卡）：打开直接看全文、不翻面不作答，按 FSRS 间隔定期阅读；「不熟 / 读完了 / 很熟」累计阅读积分，满 3 分即可升格为一般卡。',
    },
    {
        en: 'Regular cards (father cards) can be downgraded to reading cards and promoted back losslessly: highlights ⇄ cloze holes, original type and groups restored, FSRS reset for each standard.',
        zh: '一般卡（父卡）与阅读卡可无损升降级：高亮 ↔ 挖空互转，还原原类型与分组，升降级都重置 FSRS 按新标准重新开始。',
    },
    {
        en: 'Mind-map child cards added; all four child types are available for every parent type. Creation entries now cover selection/file menus, commands and JSON import.',
        zh: '子卡菜单补齐「思维导图子卡」，四种子卡对四种父卡全开放；新建阅读卡入口覆盖选中/文件菜单、命令与 JSON 导入。',
    },
    {
        en: 'FakeLink virtual links in rendered cards now copy as plain text instead of long app:// links; real internal and external links keep their link format.',
        zh: '复习卡片等处的 fakelink 虚拟链接复制时只留显示文字，不再带出长长的 app:// 链接；真实内部/外部链接仍按链接复制。',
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

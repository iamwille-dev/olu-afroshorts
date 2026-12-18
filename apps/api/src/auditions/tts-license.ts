import { createHash } from 'node:crypto'

// Changes to any displayed grant text invalidate old offers and export eligibility.
export const licenseVersion = 'tts-1'
export const license = {
  en: {
    title: 'Commercial speech license',
    paragraphs: [
      'This is optional. You can keep using the private pilot without agreeing. This separate license changes the pilot’s no-training rule only for the audio you authorize.',
      'I am 18 or older. This is my own voice and I have the right to license it. I give Afro Studios Collective Inc. non-exclusive worldwide permission to store, transcribe, process and combine my selected audio with other voices to train, test and improve Igbo and Nigerian English text-to-speech models.',
      'Afro Studios may sell access to these models, license them and commercially distribute synthetic speech. Customers may use that output commercially. Generated speech may resemble my voice. This does not allow a recognizable clone of me, impersonation, use of my image, sale or public release of my recordings, or training other types of AI.',
      'The organizer recruits and pays performers outside ÓLÚ. The app only shows payment status. I earn the listed naira rate once for each covered, approved audio take. Igbo and Nigerian English are paid separately. Earlier takes use the rate shown for the downloaded script. There are no additional royalties. Payment must be recorded before training. Video, rejected takes and private drafts are excluded.',
      'I can withdraw under Account → Voice permissions or contact olu@afroshorts.tv for withdrawal or deletion. Withdrawal stops new training use and exports. Earned fees remain due. It cannot recall speech already delivered. Removing a contribution from an existing model may require retraining.',
      'Recordings have no automatic expiry. Access is restricted to authorized staff and service providers. Consent, payment and export records are retained for administration. Backups may retain copies. See the privacy policy for details.',
    ],
    future:
      'I agree to commercial TTS use of new audio I record and submit under this license.',
    earlier:
      'Also license my previously submitted eligible audio, including pilot takes, at the rates listed below.',
  },
  ig: {
    title: 'Ikikere iji olu azụ ahịa',
    paragraphs: [
      'Ọ bụ gị ga-ahọrọ. Ị nwere ike ịga n’ihu na nnwale nzuzo ma ị kwenyeghị. Naanị ndekọ olu ị kwadoro ebe a ka a ga-eji zụọ AI n’agbanyeghị iwu nnwale mbụ.',
      'Adị m afọ iri na asatọ ma ọ bụ karịa. Olu a bụ nke m, enwekwara m ikike inye ohere iji ya. Ana m enye Afro Studios Collective Inc. ikike n’ụwa niile ịchekwa ndekọ m họọrọ, dee ihe m kwuru, hazie ya ma jikọta ya na olu ndị ọzọ iji zụọ, nwalee ma melite teknụzụ na-agụ ederede n’Igbo na Bekee Naịjirịa. M ka nwere ike inye ndị ọzọ ikike.',
      'Afro Studios nwere ike ire ohere iji teknụzụ a, nye ndị ọzọ ikikere ma jiri okwu kọmputa mepụtara azụ ahịa. Ndị ahịa nwekwara ike iji okwu ahụ azụ ahịa. Okwu ahụ nwere ike iyi olu m. Ikikere a anaghị enye ohere iṅomi olu m ka a mata na ọ bụ m, ime ka à ga-asị na ọ bụ m, iji ihu m, ire ma ọ bụ ibipụta ndekọ m, ma ọ bụ ịzụ ụdị AI ndị ọzọ.',
      'Onye nhazi na-ahọrọ ndị na-eme ihe ma na-akwụ ha ụgwọ n’èzí ÓLÚ. Ngwa a na-egosi naanị ọnọdụ ịkwụ ụgwọ. A ga-akwụ m ọnụahịa naịra e gosiri otu ugboro maka ndekọ olu ọ bụla m nyere ikike nke a kwadoro. A ga-akwụ Igbo na Bekee Naịjirịa iche iche. Ọnụahịa ederede m budatara bụ nke a ga-eji maka ndekọ mbụ. Enweghị ụgwọ ọzọ maka ojiji. A ga-edekọ ịkwụ ụgwọ tupu ọzụzụ. Vidio, ndekọ a jụrụ na nke m na-ezipụghị esoghị.',
      'Enwere m ike ịkagbu ikike na Akaụntụ → Ikike olu, ma ọ bụ zigara olu@afroshorts.tv ozi ka a kagbuo ya ma ọ bụ hichapụ ndekọ. Nke a na-akwụsị ọzụzụ ọhụrụ na mbupụ ndekọ. A ka ga-akwụ m ụgwọ m rụtarala. A pụghị iweghachi okwu e nyelarị ndị ọzọ. Iwepụ enyemaka m na teknụzụ dị adị nwere ike ịchọ ịzụ ya ọzọ.',
      'Enweghị ụbọchị a ga-ehichapụ ndekọ na-akpaghị aka. Naanị ndị ọrụ e nyere ikike na ndị na-enye ọrụ nwere ike ịhụ ha. A na-edobe ihe akaebe nke nkwenye, ụgwọ na mbupụ maka nlekọta. Nnomi ndabere nwere ike ịdịgide. Gụọ iwu nzuzo.',
    ],
    future:
      'Ekwetara m ka e jiri ndekọ olu ọhụrụ m dekọrọ ma zipụ n’okpuru ikike a zụọ teknụzụ ịgụ ederede maka azụmahịa.',
    earlier:
      'A na m enyekwa ikike maka ndekọ olu m zipụrụ mbụ, tinyere nke nnwale, n’ọnụahịa ndị dị n’okpuru.',
  },
}
export function digest(data: unknown) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex')
}
export const licenseHash = digest({ version: licenseVersion, license })

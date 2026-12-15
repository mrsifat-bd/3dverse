import { Box, CheckCheck, Image as ImageIcon, PackageCheck, Skull } from 'lucide-react'
import PrintStage from '@/components/about/PrintStage'
import './chat-print.css'

// Contact page motion graphic: one custom order as a short chat. The customer
// sends a reference photo and asks, we type and reply, then a status card follows the order through
// design, print (a skull fills in layer by layer) and delivery. Loops every
// 10 s. Everything moves with transform and opacity only (compositor, no
// JavaScript per frame); PrintStage pauses it off screen, and "reduce motion"
// shows the finished conversation. Text comes from the dictionary
// (content/<lang>/contact.story). Decorative: hidden from screen readers.
export default function ChatToPrint({ story, className = '' }) {
  const [design, print, deliver] = story.stages
  return (
    <PrintStage className={`ctp-card ${className}`}>
      <div className="ctp" aria-hidden="true" data-testid="contact-chat-print">
        <div className="ctp-head">
          <span className="ctp-avatar"><Box /></span>
          <span className="ctp-who">
            <b>{story.name}</b>
            <span className="ctp-online"><i /> {story.status}</span>
          </span>
        </div>

        <div className="ctp-body">
          <p className="ctp-msg ctp-me ctp-a1">
            {/* the reference photo customers usually send first */}
            <span className="ctp-photo"><Skull /><ImageIcon className="ctp-photo-tag" /></span>
            {story.ask}<CheckCheck className="ctp-ticks" />
          </p>
          {/* The typing dots sit where the reply will appear */}
          <div className="ctp-slot">
            <p className="ctp-typing ctp-a2"><i /><i /><i /></p>
            <p className="ctp-msg ctp-them ctp-a3">{story.reply}</p>
          </div>

          <div className="ctp-status ctp-a4">
            <div className="ctp-print">
              <Skull className="ctp-skull-ghost" />
              <span className="ctp-clip"><span className="ctp-clip-in"><Skull className="ctp-skull" /></span></span>
            </div>
            <div className="ctp-track-wrap">
              <div className="ctp-track"><span className="ctp-fill" /></div>
              <ol className="ctp-stages">
                <li><span className="ctp-dot ctp-d1" />{design}</li>
                <li><span className="ctp-dot ctp-d2" />{print}</li>
                <li><span className="ctp-dot ctp-d3" />{deliver}</li>
              </ol>
              <div className="ctp-labels">
                <span className="ctp-printing">{story.printing}…</span>
                <span className="ctp-delivered"><PackageCheck /> {story.delivered}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PrintStage>
  )
}

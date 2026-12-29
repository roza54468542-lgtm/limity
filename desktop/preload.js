// Сайт видит, что открыт в программе для Windows (может показать что-то своё)
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('P2PDesktop', { isDesktop: true, version: '1.0.0' });
